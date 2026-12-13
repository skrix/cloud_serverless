# History Lambda: reads a sensor's processed measurements
# from Aurora; camera rows get presigned image URLs.
# Its route is in api.tf.

locals {
  history_name = "${var.project}-history"
}

# The function's code: its own files plus the shared ones from lib/.
data "archive_file" "history" {
  type        = "zip"
  output_path = "${path.module}/build/history.zip"

  dynamic "source" {
    for_each = [
      "history/index.mjs",
      "history/measurements.mjs",
      "history/images.mjs",
      "lib/db.mjs",
      "lib/history-params.mjs",
      "lib/http.mjs",
      "lib/images.mjs",
    ]
    content {
      content  = file("${local.functions_dir}/${source.value}")
      filename = source.value
    }
  }
}

resource "aws_iam_role" "history" {
  name               = local.history_name
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy_attachment" "history_logs" {
  role       = aws_iam_role.history.name
  policy_arn = local.logs_policy_arn
}

resource "aws_iam_role_policy" "history_db" {
  name   = "use-database"
  role   = aws_iam_role.history.id
  policy = local.db_access_policy
}

# Sign read URLs for camera images.
resource "aws_iam_role_policy" "history_images" {
  name   = "read-camera-images"
  role   = aws_iam_role.history.id
  policy = local.camera_images_read_policy
}

resource "aws_cloudwatch_log_group" "history" {
  name              = "/aws/lambda/${local.history_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "history" {
  function_name    = local.history_name
  role             = aws_iam_role.history.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "history/index.handler"
  filename         = data.archive_file.history.output_path
  source_code_hash = data.archive_file.history.output_base64sha256
  memory_size      = 256
  # API Gateway waits at most 30 s for the response
  timeout = 29

  environment {
    variables = merge(local.db_env, local.images_env)
  }

  depends_on = [aws_cloudwatch_log_group.history, aws_iam_role_policy_attachment.history_logs]
}
