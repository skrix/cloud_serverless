# Processor: reads the queue in batches.
# Saves each message raw to DynamoDB,
# processes it and saves the result to Aurora.

locals {
  processor_name = "${var.project}-processor"
}

# The function's code: its own files plus the shared ones from lib/.
data "archive_file" "processor" {
  type        = "zip"
  output_path = "${path.module}/build/processor.zip"

  dynamic "source" {
    for_each = [
      "processor/index.mjs",
      "processor/sensors.mjs",
      "processor/measurements.mjs",
      "processor/raw-measurements.mjs",
      "processor/images.mjs",
      "lib/db.mjs",
      "lib/dynamodb.mjs",
      "lib/images.mjs",
    ]
    content {
      content  = file("${local.functions_dir}/${source.value}")
      filename = source.value
    }
  }
}

resource "aws_iam_role" "processor" {
  name               = local.processor_name
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy_attachment" "processor_logs" {
  role       = aws_iam_role.processor.name
  policy_arn = local.logs_policy_arn
}

resource "aws_iam_role_policy" "processor_db" {
  name   = "use-database"
  role   = aws_iam_role.processor.id
  policy = local.db_access_policy
}

# Write the raw copy of each message.
resource "aws_iam_role_policy" "processor_raw" {
  name = "write-raw-measurements"
  role = aws_iam_role.processor.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "dynamodb:PutItem"
      Resource = aws_dynamodb_table.raw_measurements.arn
    }]
  })
}

# Check that a camera's image is in S3 (HeadObject).
resource "aws_iam_role_policy" "processor_images" {
  name   = "read-camera-images"
  role   = aws_iam_role.processor.id
  policy = local.camera_images_read_policy
}

# For the event source mapping: Lambda reads the queue
# and deletes processed messages, using the function's role.
resource "aws_iam_role_policy" "processor_queue" {
  name = "read-queue"
  role = aws_iam_role.processor.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"]
      Resource = aws_sqs_queue.measurements.arn
    }]
  })
}

resource "aws_cloudwatch_log_group" "processor" {
  name              = "/aws/lambda/${local.processor_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "processor" {
  function_name    = local.processor_name
  role             = aws_iam_role.processor.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "processor/index.handler"
  filename         = data.archive_file.processor.output_path
  source_code_hash = data.archive_file.processor.output_base64sha256
  memory_size      = 256
  timeout          = 60 # room to wait for a paused database to resume

  environment {
    variables = merge(local.db_env, local.raw_table_env, local.images_env)
  }

  depends_on = [aws_cloudwatch_log_group.processor, aws_iam_role_policy_attachment.processor_logs]
}

# Lambda polls the queue
# and invokes the processor with batches of messages.
resource "aws_lambda_event_source_mapping" "processor" {
  event_source_arn = aws_sqs_queue.measurements.arn
  function_name    = aws_lambda_function.processor.arn

  # Up to 10 messages per invocation,
  # waiting at most 1 s to fill a batch.
  batch_size                         = 10
  maximum_batching_window_in_seconds = 1

  # The function reports which messages failed;
  # only those return to the queue.
  function_response_types = ["ReportBatchItemFailures"]

  # At most 5 processor instances at a time, however long the queue:
  # limits the load on the database, which is capped at 1 ACU.
  # A batch takes ~0.7 s, so 5 instances handle ~70 msg/s,
  # above the emulator's ~40.
  scaling_config {
    maximum_concurrency = 5
  }

  depends_on = [aws_iam_role_policy.processor_queue, aws_lambda_invocation.migrate]
}
