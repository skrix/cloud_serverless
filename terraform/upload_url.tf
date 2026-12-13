# Upload URL Lambda: checks x-api-key and returns a presigned POST
# for one camera image. Its route is in api.tf.

locals {
  upload_url_name = "${var.project}-upload-url"
}

# The function's code: its own files plus the shared ones from lib/.
data "archive_file" "upload_url" {
  type        = "zip"
  output_path = "${path.module}/build/upload-url.zip"

  dynamic "source" {
    for_each = [
      "upload-url/index.mjs",
      "upload-url/validate.mjs",
      "upload-url/images.mjs",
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

resource "aws_iam_role" "upload_url" {
  name               = local.upload_url_name
  assume_role_policy = local.lambda_assume_role_policy
}

resource "aws_iam_role_policy_attachment" "upload_url_logs" {
  role       = aws_iam_role.upload_url.name
  policy_arn = local.logs_policy_arn
}

# A presigned POST carries the signer's permissions:
# the camera can upload only what this role may put.
resource "aws_iam_role_policy" "upload_url_put" {
  name = "put-camera-images"
  role = aws_iam_role.upload_url.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "s3:PutObject"
      Resource = local.camera_images_arn
    }]
  })
}

resource "aws_cloudwatch_log_group" "upload_url" {
  name              = "/aws/lambda/${local.upload_url_name}"
  retention_in_days = 7
}

resource "aws_lambda_function" "upload_url" {
  function_name    = local.upload_url_name
  role             = aws_iam_role.upload_url.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "upload-url/index.handler"
  filename         = data.archive_file.upload_url.output_path
  source_code_hash = data.archive_file.upload_url.output_base64sha256
  memory_size      = 128
  timeout          = 5

  environment {
    variables = merge(local.images_env, { API_KEY = random_password.api_key.result })
  }

  depends_on = [aws_cloudwatch_log_group.upload_url, aws_iam_role_policy_attachment.upload_url_logs]
}
