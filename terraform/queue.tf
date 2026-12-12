# Buffer between ingest and processing. Standard queue: at-least-once delivery, no ordering.
resource "aws_sqs_queue" "measurements" {
  name = "${var.project}-measurements"
}
