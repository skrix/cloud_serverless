# Database admin: applies the schema on deploy and shows what is in the database.

locals {
  db_admin_name = "${var.project}-db-admin"
}

resource "aws_iam_role" "db_admin" {
  name               = local.db_admin_name
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy_attachment" "db_admin_logs" {
  role       = aws_iam_role.db_admin.name
  policy_arn = local.logs_policy_arn
}

resource "aws_iam_role_policy" "db_admin_db" {
  name   = "use-database"
  role   = aws_iam_role.db_admin.id
  policy = local.db_access_policy
}

resource "aws_cloudwatch_log_group" "db_admin" {
  name              = "/aws/lambda/${local.db_admin_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "db_admin" {
  function_name    = local.db_admin_name
  role             = aws_iam_role.db_admin.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "db-admin/index.handler"
  filename         = data.archive_file.db_function["db-admin"].output_path
  source_code_hash = data.archive_file.db_function["db-admin"].output_base64sha256
  memory_size      = 256
  timeout          = 60 # room to wait for a paused database to resume

  environment {
    variables = local.db_env
  }

  depends_on = [aws_cloudwatch_log_group.db_admin, aws_iam_role_policy_attachment.db_admin_logs]
}
