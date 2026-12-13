# Raw history Lambda: reads a sensor's raw measurements
# from DynamoDB. Its route is in api.tf.

locals {
  raw_history_name = "${var.project}-raw-history"
}

# The function's code: its own files plus the shared ones from lib/.
data "archive_file" "raw_history" {
  type        = "zip"
  output_path = "${path.module}/build/raw-history.zip"

  dynamic "source" {
    for_each = [
      "raw-history/index.mjs",
      "raw-history/raw-measurements.mjs",
      "lib/dynamodb.mjs",
      "lib/history-params.mjs",
      "lib/http.mjs",
    ]
    content {
      content  = file("${local.functions_dir}/${source.value}")
      filename = source.value
    }
  }
}

resource "aws_iam_role" "raw_history" {
  name               = local.raw_history_name
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy_attachment" "raw_history_logs" {
  role       = aws_iam_role.raw_history.name
  policy_arn = local.logs_policy_arn
}

# Read the raw measurements, nothing else.
resource "aws_iam_role_policy" "raw_history_read" {
  name = "read-raw-measurements"
  role = aws_iam_role.raw_history.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "dynamodb:Query"
      Resource = aws_dynamodb_table.raw_measurements.arn
    }]
  })
}

resource "aws_cloudwatch_log_group" "raw_history" {
  name              = "/aws/lambda/${local.raw_history_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "raw_history" {
  function_name    = local.raw_history_name
  role             = aws_iam_role.raw_history.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "raw-history/index.handler"
  filename         = data.archive_file.raw_history.output_path
  source_code_hash = data.archive_file.raw_history.output_base64sha256
  memory_size      = 256
  timeout          = 29 # API Gateway waits at most 30 s for the response

  environment {
    variables = local.raw_table_env
  }

  depends_on = [aws_cloudwatch_log_group.raw_history, aws_iam_role_policy_attachment.raw_history_logs]
}
