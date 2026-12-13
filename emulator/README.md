# Емулятор датчиків

Три датчики (температура, вологість, освітленість) надсилають вимірювання HTTP-запитом `POST`,
кожен зі своїм інтервалом із [`sensors.json`](sensors.json) (20–100 мс). Камера раз на 10–30 с
надсилає зображення. Кожні 5 с емулятор пише в журнал, скільки повідомлень надіслано і скільки
з помилкою. Node.js 24, без залежностей.

```json
{
  "sensor_id": "temperature-01",
  "sensor_type": "temperature",
  "value": 21.37,
  "unit": "Cel",
  "location": { "lat": 50.4501, "lon": 30.5234 },
  "measured_at": "2026-12-12T20:44:54.912Z"
}
```

Камера ([`src/camera.js`](src/camera.js)) бере один зі зразків зображень з [`images/`](images)
(70–270 КБ), отримує presigned POST від `POST /uploads`, завантажує зображення напряму в S3,
а потім надсилає вимірювання з ключем об'єкта. Значення — розмір зображення в байтах.

```json
{
  "sensor_id": "camera-01",
  "sensor_type": "camera",
  "value": 174221,
  "unit": "By",
  "location": { "lat": 50.4489, "lon": 30.526 },
  "measured_at": "2026-12-13T17:24:35.244Z",
  "object_key": "camera/camera-01/e635b690-d47a-4d61-8a6d-1abdfc9546b8.jpg"
}
```

## Налаштування

| Змінна             | Типово         |                                  |
|--------------------|----------------|----------------------------------|
| `API_URL`          | обов'язкова    | адреса API: `/measurements`, `/uploads` |
| `API_KEY`          | обов'язкова    | надсилається в заголовку `x-api-key` |
| `DURATION_SECONDS` | `30`           | зупинитися через стільки секунд; `0` — до Ctrl+C |
| `SENSORS_FILE`     | `sensors.json` | ідентифікатори, типи, інтервали і координати датчиків |

## Запуск

Локально, з тестовим приймачем (mock):

```sh
cd emulator
cp .env.example .env
npm run mock            # термінал 1: приймач на PORT з .env
npm start               # термінал 2
```

Емулятор і mock разом у Docker Compose:

```sh
cd emulator
docker compose up --build                  # DURATION_SECONDS=120 docker compose up — довший запуск
```

На хмарну адресу, 5 хвилин для демонстрації:

```sh
cd emulator
docker compose run --rm --no-deps \
  -e API_URL="$(terraform -chdir=../terraform output -raw api_url)" \
  -e API_KEY="$(terraform -chdir=../terraform output -raw api_key)" \
  -e DURATION_SECONDS=300 \
  emulator
```

Емулятор пише кожен запит з відповіддю, а кожні 5 с — підсумок:

```
2026-12-12T21:07:48.134Z humidity-01 44.76 % -> 202 19 ms {"message_id":"15072de2-..."}
2026-12-12T21:07:48.136Z light-01 304.36 lx -> 202 6 ms {"message_id":"e6d582ec-..."}
2026-12-12T21:07:49.238Z temperature-01 21.05 Cel -> ERROR 30 ms fetch failed
2026-12-12T21:07:53.030Z total: sent=190 errors=1
2026-12-13T17:24:35.317Z camera-01 174221 By -> 202 724 ms {"message_id":"5b18e7f1-..."}
2026-12-13T17:25:33.304Z done: sent=2894 errors=0
```

Час у рядку камери включає завантаження в S3. Помилка завантаження рахується як помилка
надсилання:

```
2026-12-13T16:28:54.409Z camera-01 -> ERROR 21 ms upload to S3 -> 400 EntityTooLarge
```

Mock пише кожен отриманий запит:

```
2026-12-12T21:07:48.130Z 202 #1 id=15072de2-... {"sensor_id":"humidity-01","sensor_type":"humidity","value":44.76,...}
2026-12-12T21:07:50.002Z 401 POST /measurements invalid x-api-key
2026-12-13T13:31:52.651Z 200 upload for camera/camera-01/26eaf71e-....jpg
2026-12-13T13:31:52.656Z 204 /s3 111756 B
```
