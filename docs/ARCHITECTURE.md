# Архітектура

IoT-конвеєр на AWS (`eu-north-1`): емулятор надсилає вимірювання через API Gateway у чергу,
функція-обробник записує їх у дві бази, окремі функції повертають історію. Зображення камери
йдуть напряму в S3, повз чергу і базу. Усі обчислення — функції Lambda, усі ресурси — у
[Terraform](../terraform).

## Огляд

![Огляд архітектури](images/architecture.svg)

| Компонент | Terraform | Призначення |
|---|---|---|
| Емулятор | — ([`emulator/`](../emulator)) | 3 датчики раз на 20–100 мс, камера раз на 10–30 с; єдиний компонент поза хмарою |
| API Gateway, HTTP API | [`api.tf`](../terraform/api.tf) | публічна HTTPS-адреса, 4 маршрути, обмеження 100 запитів/с |
| `ingest` | [`ingest.tf`](../terraform/ingest.tf) | перевіряє `x-api-key` і поля, кладе повідомлення в чергу, відповідає `202` |
| `upload-url` | [`upload_url.tf`](../terraform/upload_url.tf) | видає камері presigned POST на одне зображення в S3 |
| SQS `measurements` | [`queue.tf`](../terraform/queue.tf) | буфер між прийманням і обробкою; повідомлення невидиме 120 с, поки його обробляють |
| SQS `measurements-dlq` | [`queue.tf`](../terraform/queue.tf) | повідомлення, які не вдалося обробити тричі; зберігаються 14 днів |
| Аларм → SNS | [`alerts.tf`](../terraform/alerts.tf) | лист, щойно в DLQ з'являється повідомлення |
| `processor` | [`processor.tf`](../terraform/processor.tf) | пакети по 10, не більше 5 одночасно: сире повідомлення в DynamoDB, обробка за типом, рядок в Aurora |
| DynamoDB `raw-measurements` | [`dynamodb.tf`](../terraform/dynamodb.tf) | повідомлення як надіслані, ключі `sensor_id` + `measured_at` |
| RDS Data API | [`database.tf`](../terraform/database.tf) | SQL через HTTPS: функції не тримають з'єднань з базою і не потребують VPC |
| Aurora Serverless v2 (PostgreSQL 18) | [`database.tf`](../terraform/database.tf) | оброблені вимірювання; 0–1 ACU, засинає через 5 хв без запитів |
| Secrets Manager | [`database.tf`](../terraform/database.tf) | пароль бази: створює і зберігає сам RDS (`manage_master_user_password`), Data API читає його звідти |
| S3 `images` | [`images.tf`](../terraform/images.tf) | зображення камери; приватний, об'єкти видаляються через 7 днів |
| `history` | [`history.tf`](../terraform/history.tf) | `GET /sensors/{id}/history` з Aurora; для камери — presigned GET на зображення |
| `raw-history` | [`raw_history.tf`](../terraform/raw_history.tf) | `GET /sensors/{id}/raw-history` з DynamoDB |
| `db-admin` | [`db_admin.tf`](../terraform/db_admin.tf) | схема бази під час `terraform apply` і перевірки вручну: до Aurora немає доступу ззовні |
| Бюджет | [`budget.tf`](../terraform/budget.tf) | лист при перевищенні місячного бюджету |

Функції працюють поза VPC: до Aurora вони звертаються лише через Data API, до решти сервісів —
через публічні API AWS з правами своєї ролі IAM. Кожна функція має окрему роль лише з тими
діями, які їй потрібні.

## Детально: модулі коду

Кожна функція — тека в [`functions/`](../functions) за одним шаблоном
([functions/README.md](../functions/README.md)): `index.mjs` — лише обробник події, решта —
модулі з однією задачею, названі за сховищем, з яким працюють: `measurements.mjs` — Aurora,
`raw-measurements.mjs` — DynamoDB, `images.mjs` — S3.

```mermaid
flowchart LR
    subgraph EMU["emulator/src"]
        e_index["index.js<br/>таймер на кожен датчик"]
        e_sensors["sensors.js<br/>значення, повідомлення"]
        e_camera["camera.js<br/>зображення → S3"]
        e_sender["sender.js<br/>POST, лічильники"]
        e_index --> e_sensors
        e_index --> e_camera
        e_index --> e_sender
    end

    subgraph API["API Gateway"]
        r_meas["POST /measurements"]
        r_up["POST /uploads"]
        r_hist["GET /sensors/{id}/history"]
        r_raw["GET /sensors/{id}/raw-history"]
    end

    subgraph ING["ingest"]
        i_index["index.mjs<br/>ключ, JSON, відповідь"]
        i_validate["validate.mjs<br/>поля, object_key"]
        i_index --> i_validate
    end

    subgraph UP["upload-url"]
        u_index["index.mjs<br/>ключ, JSON, відповідь"]
        u_validate["validate.mjs<br/>sensor_id, content_type"]
        u_images["images.mjs<br/>presigned POST"]
        u_index --> u_validate
        u_index --> u_images
    end

    subgraph PROC["processor"]
        p_index["index.mjs<br/>пакет, batchItemFailures"]
        p_raw["raw-measurements.mjs<br/>PutItem"]
        p_sensors["sensors.mjs<br/>PROCESSORS за типом"]
        p_images["images.mjs<br/>HeadObject"]
        p_meas["measurements.mjs<br/>INSERT ON CONFLICT"]
        p_index -- "1" --> p_raw
        p_index -- "2" --> p_sensors
        p_sensors -- "camera" --> p_images
        p_index -- "3" --> p_meas
    end

    subgraph HIST["history"]
        h_index["index.mjs<br/>параметри, відповідь"]
        h_meas["measurements.mjs<br/>SELECT"]
        h_images["images.mjs<br/>presigned GET"]
        h_index --> h_meas
        h_meas --> h_images
    end

    subgraph RAW["raw-history"]
        rh_index["index.mjs<br/>параметри, відповідь"]
        rh_raw["raw-measurements.mjs<br/>Query"]
        rh_index --> rh_raw
    end

    subgraph ADMIN["db-admin"]
        d_index["index.mjs<br/>action"]
        d_meas["measurements.mjs<br/>applySchema, stats, latest, explain"]
        d_schema["schema.sql"]
        d_index --> d_meas
        d_meas --> d_schema
    end

    SQS[("SQS measurements")]
    DLQ[("SQS measurements-dlq")]
    DDB[("DynamoDB raw-measurements")]
    DATA["RDS Data API"]
    AUR[("Aurora PostgreSQL")]
    S3[("S3 images")]
    TF["terraform apply"]

    e_sender --> r_meas
    e_camera --> r_up
    e_camera -- "файл" --> S3
    r_meas --> i_index
    r_up --> u_index
    r_hist --> h_index
    r_raw --> rh_index

    i_index -- "SendMessage" --> SQS
    SQS -- "пакети по 10" --> p_index
    SQS -- "3-тя невдача" --> DLQ
    p_raw --> DDB
    p_images --> S3
    p_meas --> DATA
    p_sensors -- "попереднє значення" --> DATA
    h_meas --> DATA
    rh_raw --> DDB
    d_meas --> DATA
    DATA --> AUR
    TF -- "migrate" --> d_index
```

Підписи `presigned POST` і `presigned GET` функції створюють локально, без запиту до S3:
стрілки до S3 від них немає, бо до S3 звертається той, хто отримав посилання.

### Спільний код

[`functions/lib`](../functions/lib) — модулі, які використовують кілька функцій. У zip-архів
функції потрапляють лише ті, що їй потрібні: список файлів — у `archive_file` її `.tf`.

| Модуль | Що робить | Хто використовує |
|---|---|---|
| `http.mjs` | читання тіла запиту, JSON, відповідь | `ingest`, `upload-url`, `history`, `raw-history` |
| `api-key.mjs` | перевірка `x-api-key` порівнянням за сталий час | `ingest`, `upload-url` |
| `db.mjs` | SQL через Data API, повтор, поки база прокидається | `processor`, `history`, `db-admin` |
| `dynamodb.mjs` | клієнт DynamoDB, назва таблиці, формат ключа сортування | `processor`, `raw-history` |
| `history-params.mjs` | перевірка `from`, `to`, `limit` | `history`, `raw-history` |
| `images.mjs` | бакет, межа 1 МБ, типи зображень, тека датчика | `ingest`, `upload-url`, `processor`, `history` |

### Шляхи даних

**Запис вимірювання.** `sender.js` → `POST /measurements` → `ingest`: `index.mjs` перевіряє
ключ, `validate.mjs` — поля → SQS → `processor`: `index.mjs` для кожного повідомлення пакета
(1) зберігає сире в DynamoDB, (2) обробляє за типом у `sensors.mjs`, (3) записує рядок в Aurora.
Невдалі повідомлення пакета повертаються в чергу (`batchItemFailures`), після третьої невдачі —
у DLQ ([PROCESSING.md](PROCESSING.md), [DLQ.md](DLQ.md)).

**Зображення.** `camera.js` → `POST /uploads` → `upload-url` → presigned POST → файл напряму
в S3 → звичайне вимірювання з `object_key` тим самим шляхом, що й інші. `processor` перевіряє
зображення через `HeadObject` ([BLOB.md](BLOB.md)).

**Читання.** `GET …/history` → `history` → SQL через Data API, для камери — presigned GET
([DATA.md](DATA.md)). `GET …/raw-history` → `raw-history` → DynamoDB `Query`
([NOSQL.md](NOSQL.md)).
