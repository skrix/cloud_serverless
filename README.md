# cloud_serverless

Lab 3: IoT sensor data processing with serverless services on AWS.

```
emulator ─POST─▶ API Gateway ─▶ ingest λ ─▶ SQS ─▶ processor λ ─▶ Data API ─▶ Aurora Serverless v2 (PostgreSQL)
client ──GET /sensors/{id}/history─▶ API Gateway ─▶ history λ ─┘
```

Public ingest URL: _added after deploy_

## Structure

```
emulator/    sensor emulator (Node.js, Dockerfile)
functions/   Lambda functions (Node.js)
terraform/   all AWS infrastructure
docs/        architecture and per-task docs
```
