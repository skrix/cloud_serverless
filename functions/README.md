# Functions

Lambda functions on Node.js 24. No npm dependencies: the AWS SDK comes with the Lambda runtime.

| Function | Trigger | Does |
|----------|---------|------|
| `ingest` | `POST /measurements` | checks the key, validates, sends to the queue |
| `upload-url` | `POST /uploads` | checks the key, returns a presigned POST for one camera image |
| `processor` | the queue | saves the raw message to DynamoDB, processes by `sensor_type` (a camera: checks the image is in S3), saves to Aurora |
| `history` | `GET /sensors/{sensor_id}/history` | reads a sensor's processed measurements from Aurora, newest first; camera rows get a presigned image URL |
| `raw-history` | `GET /sensors/{sensor_id}/raw-history` | reads a sensor's raw messages from DynamoDB, newest first |
| `db-admin` | Terraform apply, or by hand | creates the table; `stats`, `latest`, `explain` |

## Files

Each function is a folder:

- `index.mjs`: the handler only;
- `validate.mjs`: input checks, returns a list of problems;
- `measurements.mjs`: the SQL for the `measurements` table in Aurora;
- `raw-measurements.mjs`: reads or writes the raw measurements table in DynamoDB;
- `images.mjs`: the camera images in S3;
- anything else is the function's own logic, one job per file.

Shared code is in `lib/`: `db.mjs` (SQL through the Data API), `dynamodb.mjs` (DynamoDB client),
`history-params.mjs` (checks of `from`, `to`, `limit`), `http.mjs` (HTTP requests and responses),
`api-key.mjs` (the `x-api-key` check) and `images.mjs` (the S3 bucket and image limits).

## Terraform

One file per function, `terraform/<name>.tf`: the zip with its list of files, IAM role, log group,
the function. HTTP routes are in `api.tf`, settings shared by all functions in `functions.tf`.
