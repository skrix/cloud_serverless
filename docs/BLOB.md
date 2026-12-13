# Бінарні дані: камера і S3

Камера раз на 10–30 с надсилає зображення до 1 МБ. Зображення не проходить ні через API
приймача, ні через чергу, ні через базу: емулятор завантажує його напряму в S3 за
presigned URL, а далі надсилає звичайне вимірювання з ключем об'єкта. У базі зберігається
лише ключ, а історія повертає тимчасове посилання на зображення.

## Послідовність

```mermaid
sequenceDiagram
    participant C as Камера (емулятор)
    participant U as upload-url λ
    participant S3 as S3 images
    participant I as ingest λ
    participant Q as SQS
    participant P as processor λ
    participant DB as Aurora
    participant H as history λ
    participant K as Клієнт

    C->>U: POST /uploads {sensor_id, content_type}
    U-->>C: 200 {url, fields, object_key}<br/>presigned POST на 5 хв
    C->>S3: POST url: fields + файл
    S3-->>C: 204 (або 400/403, якщо порушено умови)
    C->>I: POST /measurements {value: розмір, unit: "By", object_key}
    I-->>C: 202 {message_id}
    I->>Q: повідомлення (~300 B, без зображення)
    Q->>P: пакет
    P->>S3: HeadObject object_key
    S3-->>P: ContentLength
    P->>DB: INSERT ... object_key
    K->>H: GET /sensors/camera-01/history
    H->>DB: SELECT
    H-->>K: рядки + image_url (presigned GET на 15 хв)
    K->>S3: GET image_url
    S3-->>K: 200 image/jpeg
```

## Чому зображення не йде через чергу і базу

**Черга.** Повідомлення SQS обмежене 1 МіБ і має бути текстом, тож зображення довелося б
кодувати в base64 (+33 %): зображення в 1 МБ стає ~1.33 МБ і вже не вміщується. Навіть
менші зображення дорожчі: SQS рахує кожні 64 КБ повідомлення як окремий запит, тож
200 КБ — це 4 запити замість одного. Через приймач тоді йшли б мегабайти, хоча
`ingest` лише перевіряє поля і кладе повідомлення в чергу. Так само їх читав би `processor`,
хоча йому потрібен лише розмір.

**База.** Aurora зберігає рядки для запитів: індекс `(sensor_id, measured_at)`, вибірка
історії. Зображення в `bytea` збільшили б таблицю в тисячі разів (рядок вимірювання —
сотні байтів, зображення — сотні кілобайтів). Тоді в базі б росли сховище, резервні
копії і час `SELECT`. Відповідь Data API обмежена 1 МіБ, тож історія з кількома
зображеннями просто не повернулася б.

**S3** зроблений саме для файлів: зберігає об'єкти до 5 ТБ, дешевший за сховище бази,
віддає файли напряму клієнтам і сам видаляє старі за правилом життєвого циклу. Тому через
чергу і базу йде лише ключ: `camera/camera-01/63ba3151-700a-460b-b86f-294ded5f5870.jpg`.

## Що таке presigned URL

Бакет приватний: без облікових даних AWS S3 відповідає `403 AccessDenied` на будь-який
запит. Presigned URL — це запит до S3, вже підписаний обліковими даними того, хто має
доступ (тут — роль функції Lambda). Підпис (AWS Signature V4) містить:

- **що можна зробити:** одну операцію з одним об'єктом (`PutObject` або `GetObject` цього ключа);
- **до коли:** час створення і термін дії;
- **хто дозволив:** ідентифікатор облікових даних підписувача, але не сам секретний ключ.

Хто має URL, той може виконати саме цю операцію, без облікових даних AWS, поки не мине
термін. Змінити ключ, операцію чи термін не можна: підпис перестане збігатися. Підпис
обчислюється локально у функції, без запиту до S3, і дає не більше прав, ніж має
підписувач: якщо в його ролі немає `s3:GetObject`, підписане посилання теж не спрацює.
Відкликати виданий URL можна лише так само — забравши права в підписувача.

У проєкті два види:

| | Завантаження | Читання |
|---|---|---|
| Хто видає | `upload-url`, `POST /uploads` | `history`, поле `image_url` |
| Операція | presigned **POST** (форма) | presigned **GET** |
| Термін | 5 хв | 15 хв |
| Права ролі | `s3:PutObject` на `camera/*` | `s3:GetObject` на `camera/*` |

**Чому POST, а не PUT.** Presigned PUT підписує лише ключ і заголовки, розмір файлу він
не обмежує. Presigned POST підписує *політику* — список умов, які S3 перевіряє під час
завантаження ([`upload-url/images.mjs`](../functions/upload-url/images.mjs)):

```json
{
  "expiration": "2026-12-13T17:31:43Z",
  "conditions": [
    ["content-length-range", 1, 1048576],
    ["eq", "$Content-Type", "image/jpeg"],
    {"bucket": "iot-hub-serverless-images-..."},
    {"key": "camera/camera-01/d659af87-d4dd-4193-ac9a-4f723fd67b64.jpg"},
    ...
  ]
}
```

Розмір 1 Б – 1 МБ, тип із запиту, один конкретний ключ. Ключ генерує функція
(`camera/{sensor_id}/{uuid}.{jpg|png}`), а не емулятор, тому датчик не може записати
файл в іншу теку чи поверх чужого.

## Як це працює

| Крок | Де | Що відбувається |
|---|---|---|
| Бакет | [`images.tf`](../terraform/images.tf) | приватний, усі 4 налаштування public access block увімкнені, об'єкти видаляються через 7 днів |
| Видача URL | [`upload-url`](../functions/upload-url) | перевіряє `x-api-key`, `sensor_id` (`[a-z0-9-]+`), `content_type` (`image/jpeg`, `image/png`) |
| Завантаження | [`emulator/src/camera.js`](../emulator/src/camera.js) | форма: спершу підписані поля, файл останнім; S3 відповідає `204` |
| Повідомлення | [`ingest/validate.mjs`](../functions/ingest/validate.mjs) | тип `camera`, `value` — розмір у байтах (`By`, UCUM), `object_key` має бути в `camera/{sensor_id}/` |
| Перевірка | [`processor/images.mjs`](../functions/processor/images.mjs) | `HeadObject`: зображення є, значення — розмір у S3; інший розмір у повідомленні — `anomaly` |
| Збереження | [`schema.sql`](../functions/db-admin/schema.sql) | колонка `object_key text` (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS` для наявної таблиці) |
| Читання | [`history/images.mjs`](../functions/history/images.mjs) | для рядків з `object_key` додає `image_url` |

Якщо зображення немає (повідомлення з ключем, але без завантаження), `HeadObject` падає,
повідомлення повертається в чергу і після трьох спроб переходить у DLQ ([DLQ.md](DLQ.md)).
Без `s3:ListBucket` S3 відповідає на відсутній ключ `403`, а не `404` (щоб не розкривати,
які ключі існують), тому обидва коди означають «зображення не знайдено».

## Перевірка

Емулятор 75 с на хмарну адресу: 2894 повідомлення, 0 помилок, з них 4 знімки камери.
Повний цикл знімка (запит URL, завантаження, повідомлення) — 0.36–0.72 с.

```
17:24:35.317Z camera-01 174221 By -> 202 724 ms {"message_id":"5b18e7f1-..."}
17:24:45.878Z camera-01 203656 By -> 202 370 ms {"message_id":"8ca2222c-..."}
17:25:10.098Z camera-01 174221 By -> 202 431 ms {"message_id":"996e17ba-..."}
17:25:20.626Z camera-01 203656 By -> 202 361 ms {"message_id":"3940a133-..."}
```

У S3 — 4 об'єкти з тими самими розмірами:

```sh
aws s3api list-objects-v2 --bucket "$(terraform output -raw images_bucket)" --prefix camera/
```

```
camera/camera-01/63ba3151-700a-460b-b86f-294ded5f5870.jpg  203656
camera/camera-01/8778f512-4024-4b91-bca0-3cbdeaec84fa.jpg  203656
camera/camera-01/8d0d124b-fc24-4293-a1be-742d40c0d05a.jpg  174221
camera/camera-01/e635b690-d47a-4d61-8a6d-1abdfc9546b8.jpg  174221
```

Історія повертає ключ і посилання:

```sh
curl "$API/sensors/camera-01/history?limit=1"
```

```json
[{"sensor_id":"camera-01","sensor_type":"camera","value":203656,"unit":"By",
  "location":{"lat":50.4489,"lon":30.526},"measured_at":"2026-12-13T17:25:20.552Z",
  "delta":null,"anomaly":null,
  "object_key":"camera/camera-01/63ba3151-700a-460b-b86f-294ded5f5870.jpg",
  "image_url":"https://iot-hub-serverless-images-....s3.eu-north-1.amazonaws.com/camera/camera-01/63ba3151-...jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&...&X-Amz-Expires=900&X-Amz-Signature=..."}]
```

`raw-history` повертає повідомлення як є, з `object_key`, без посилання.

Доступ до зображення:

| Запит | Відповідь |
|---|---|
| `image_url` з історії | `200 image/jpeg`, 203656 B, коректний JPEG |
| той самий URL зі зміненим підписом | `403` |
| URL об'єкта без підпису | `403 AccessDenied` |

Порушення умов завантаження і перевірок:

| Запит | Відповідь |
|---|---|
| `POST /uploads` без ключа | `401 invalid x-api-key` |
| `POST /uploads` з `sensor_id` `Camera/../x` і `image/gif` | `400`: обидві помилки |
| файл 1.1 МБ | `400 EntityTooLarge`: *Your proposed upload exceeds the maximum allowed size* |
| інший ключ (`camera/camera-02/stolen.jpg`) | `403 AccessDenied`: *Policy Condition failed: ["eq", "$key", ...]* |
| `Content-Type: text/html` | `403 AccessDenied`: *Policy Condition failed: ["eq", "$Content-Type", "image/jpeg"]* |
| коректний файл 72 КБ | `204` |
| повідомлення `camera-02` з ключем `camera/camera-01/...` | `400 object_key must be an image in camera/<sensor_id>/` |
| повідомлення камери без `object_key` | `400`, та сама помилка |
| повідомлення з `value` 99999 для файлу 72082 B | `202`; в історії `value` 72082, `anomaly` `sent 99999 By, stored 72082 By` |

## Обмеження

- **Повторне завантаження.** Протягом 5 хв ту саму форму можна відправити ще раз
  (перевірено: другий `204`), і файл буде перезаписано. Але лише за тим самим ключем,
  в межах 1 МБ і того самого типу.
- **Зображення без повідомлення.** Якщо емулятор завантажив файл, але не надіслав
  повідомлення, файл лишається без рядка в базі; правило життєвого циклу видалить його
  через 7 днів.
- **Рядки довше за зображення.** Через 7 днів зображення видаляється, а рядок в Aurora
  лишається: `image_url` для старих рядків поверне `403`. Для лабораторної це свідомий
  компроміс щодо вартості сховища.
- **Перехід у DLQ** через відсутнє зображення перевірено на функції з підставленим S3,
  але не в хмарі: він надсилає лист-тривогу.
