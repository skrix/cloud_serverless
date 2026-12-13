# Public HTTP endpoints, one route per Lambda:
#   POST /measurements                    -> ingest
#   POST /uploads                         -> upload-url (S3 presigned POST)
#   GET  /sensors/{sensor_id}/history     -> history (Aurora)
#   GET  /sensors/{sensor_id}/raw-history -> raw-history (DynamoDB)

resource "aws_apigatewayv2_api" "main" {
  name          = var.project
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.main.id
  name        = "$default"
  auto_deploy = true

  # Caps requests per second,
  # so a runaway client cannot run up the bill.
  default_route_settings {
    throttling_rate_limit  = 100
    throttling_burst_limit = 200
  }
}

resource "aws_apigatewayv2_integration" "ingest" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.ingest.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "ingest" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "POST /measurements"
  target    = "integrations/${aws_apigatewayv2_integration.ingest.id}"
}

# Lets API Gateway invoke the Lambda, for this route only.
resource "aws_lambda_permission" "api_ingest" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.ingest.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/POST/measurements"
}

resource "aws_apigatewayv2_integration" "history" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.history.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "history" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "GET /sensors/{sensor_id}/history"
  target    = "integrations/${aws_apigatewayv2_integration.history.id}"
}

# Lets API Gateway invoke the Lambda, for this route only.
resource "aws_lambda_permission" "api_history" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.history.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/sensors/{sensor_id}/history"
}

resource "aws_apigatewayv2_integration" "raw_history" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.raw_history.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "raw_history" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "GET /sensors/{sensor_id}/raw-history"
  target    = "integrations/${aws_apigatewayv2_integration.raw_history.id}"
}

# Lets API Gateway invoke the Lambda, for this route only.
resource "aws_lambda_permission" "api_raw_history" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.raw_history.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/sensors/{sensor_id}/raw-history"
}

resource "aws_apigatewayv2_integration" "upload_url" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.upload_url.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "upload_url" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "POST /uploads"
  target    = "integrations/${aws_apigatewayv2_integration.upload_url.id}"
}

# Lets API Gateway invoke the Lambda, for this route only.
resource "aws_lambda_permission" "api_upload_url" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.upload_url.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/POST/uploads"
}
