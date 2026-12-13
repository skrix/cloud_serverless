# Ingest Lambda:
# checks x-api-key, validates the body, sends it to the queue.

locals {
  ingest_name = "${var.project}-ingest"
}

# The function's code: its own files plus the shared ones from lib/.
data "archive_file" "ingest" {
  type        = "zip"
  output_path = "${path.module}/build/ingest.zip"

  dynamic "source" {
    for_each = [
      "ingest/index.mjs",
      "ingest/validate.mjs",
      "lib/api-key.mjs",
      "lib/http.mjs",
      "lib/images.mjs",
    ]
    content {
      content  = file("${local.functions_dir}/${source.value}")
      filename = source.value
    }
  }
}

resource "aws_iam_role" "ingest" {
  name               = local.ingest_name
  assume_role_policy = local.lambda_assume_role_policy
}

# Write its own logs to CloudWatch.
resource "aws_iam_role_policy_attachment" "ingest_logs" {
  role       = aws_iam_role.ingest.name
  policy_arn = local.logs_policy_arn
}

# Send to this one queue, nothing else.
resource "aws_iam_role_policy" "ingest_send" {
  name = "send-to-queue"
  role = aws_iam_role.ingest.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "sqs:SendMessage"
      Resource = aws_sqs_queue.measurements.arn
    }]
  })
}

# Created here instead of by Lambda,
# so it gets a retention period and is removed on destroy.
resource "aws_cloudwatch_log_group" "ingest" {
  name              = "/aws/lambda/${local.ingest_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "ingest" {
  function_name    = local.ingest_name
  role             = aws_iam_role.ingest.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "ingest/index.handler"
  filename         = data.archive_file.ingest.output_path
  source_code_hash = data.archive_file.ingest.output_base64sha256
  memory_size      = 128
  timeout          = 5

  environment {
    variables = {
      QUEUE_URL = aws_sqs_queue.measurements.url
      API_KEY   = random_password.api_key.result
    }
  }

  depends_on = [aws_cloudwatch_log_group.ingest, aws_iam_role_policy_attachment.ingest_logs]
}

# Shared by the emulator, ingest and upload-url;
# stored only in the Terraform state.
resource "random_password" "api_key" {
  length  = 32
  special = false
}
