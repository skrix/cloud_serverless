# Processor: reads the queue in batches, processes each measurement and saves it to the database.

locals {
  processor_name = "${var.project}-processor"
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
  filename         = data.archive_file.db_function["processor"].output_path
  source_code_hash = data.archive_file.db_function["processor"].output_base64sha256
  memory_size      = 256
  timeout          = 60 # room to wait for a paused database to resume

  environment {
    variables = local.db_env
  }

  depends_on = [aws_cloudwatch_log_group.processor, aws_iam_role_policy_attachment.processor_logs]
}
