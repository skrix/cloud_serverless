# cloud_serverless

Лабораторна робота 3: обробка даних IoT-датчиків на безсерверних сервісах AWS
(регіон `eu-north-1`). Уся інфраструктура описана в Terraform.

## Архітектура

![Архітектура: емулятор, API Gateway, Lambda, SQS, Aurora, DynamoDB, S3](docs/images/architecture.svg)

**Запис.** Емулятор надсилає кожне вимірювання `POST /measurements` із ключем
`x-api-key`. Функція `ingest` перевіряє ключ і поля та кладе повідомлення в
чергу SQS, відповідь — `202`. Функція `processor` забирає повідомлення
пакетами по 10, спершу зберігає сире повідомлення в DynamoDB, потім обробляє
його за типом датчика і записує рядок в Aurora Serverless v2 (PostgreSQL)
через RDS Data API.

**Зображення.** Камера раз на 10–30 с отримує presigned POST
від `POST /uploads`, завантажує зображення (до 1 МБ) напряму в приватний
бакет S3 і надсилає звичайне вимірювання з ключем об'єкта. Через чергу і
базу проходить лише ключ, не саме зображення.

**Читання.** `GET /sensors/{sensor_id}/history` читає оброблені дані з Aurora;
для камери кожен рядок має `image_url` — presigned GET на 15 хв.
`GET /sensors/{sensor_id}/raw-history` читає сирі повідомлення з DynamoDB.

**Збої.** Повідомлення, що не обробилося тричі, переходить у чергу
`measurements-dlq`; аларм CloudWatch надсилає лист через SNS.

## Публічні адреси

| Призначення | Адреса |
|---|---|
| приймач вимірювань | `POST https://d52dn36mek.execute-api.eu-north-1.amazonaws.com/measurements` |
| завантаження зображень | `POST https://d52dn36mek.execute-api.eu-north-1.amazonaws.com/uploads` |
| історія | `GET https://d52dn36mek.execute-api.eu-north-1.amazonaws.com/sensors/{sensor_id}/history` |
| сира історія | `GET https://d52dn36mek.execute-api.eu-north-1.amazonaws.com/sensors/{sensor_id}/raw-history` |

`POST`-запити потребують заголовка `x-api-key`:
`terraform -chdir=terraform output -raw api_key`.

## Структура проєкту

```
emulator/      емулятор датчиків і камери (Node.js, Dockerfile)
  images/      зразки зображень для камери
  src/         код емулятора і локальний mock приймача
functions/     функції Lambda (Node.js), по папці на функцію
  lib/         спільний код функцій
terraform/     уся інфраструктура AWS, по файлу на функцію
docs/          документація до завдань
  images/      схема архітектури і скріншоти
```

## Документація

| Файл | Про що |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | огляд і модулі коду |
| [docs/INGEST.md](docs/INGEST.md) | приймач і черга |
| [docs/PROCESSING.md](docs/PROCESSING.md) | обробка повідомлень |
| [docs/DATA.md](docs/DATA.md) | реляційна база і історія |
| [docs/DLQ.md](docs/DLQ.md) | черга помилок і аларм |
| [docs/NOSQL.md](docs/NOSQL.md) | сирі повідомлення в DynamoDB |
| [docs/BLOB.md](docs/BLOB.md) | зображення камери в S3, presigned URL |
| [emulator/README.md](emulator/README.md) | запуск емулятора |
| [functions/README.md](functions/README.md) | будова функцій |
