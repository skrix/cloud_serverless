output "api_url" {
  description = "API_URL for the emulator: routes are in api.tf"
  value       = aws_apigatewayv2_api.main.api_endpoint
}

output "api_key" {
  description = "API_KEY for the emulator: terraform output -raw api_key"
  value       = random_password.api_key.result
  sensitive   = true
}

output "queue_url" {
  description = "Measurements queue, for checking messages with the AWS CLI"
  value       = aws_sqs_queue.measurements.url
}

output "dlq_url" {
  description = "Dead-letter queue: messages the processor failed 3 times"
  value       = aws_sqs_queue.measurements_dlq.url
}

output "images_bucket" {
  description = "S3 bucket with the camera images"
  value       = aws_s3_bucket.images.bucket
}
