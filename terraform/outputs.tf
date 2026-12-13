output "ingest_url" {
  description = "INGEST_URL for the emulator"
  value       = "${aws_apigatewayv2_api.main.api_endpoint}/measurements"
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

output "history_url" {
  description = "History of one sensor: replace {sensor_id}, add ?from=&to=&limit="
  value       = "${aws_apigatewayv2_api.main.api_endpoint}/sensors/{sensor_id}/history"
}

output "dlq_url" {
  description = "Dead-letter queue: messages the processor failed 3 times"
  value       = aws_sqs_queue.measurements_dlq.url
}

output "raw_history_url" {
  description = "Raw history from DynamoDB: replace {sensor_id}, add ?from=&to=&limit="
  value       = "${aws_apigatewayv2_api.main.api_endpoint}/sensors/{sensor_id}/raw-history"
}

output "upload_url" {
  description = "UPLOAD_URL for the emulator's camera: presigned POST for one image"
  value       = "${aws_apigatewayv2_api.main.api_endpoint}/uploads"
}

output "images_bucket" {
  description = "S3 bucket with the camera images"
  value       = aws_s3_bucket.images.bucket
}
