# Buffer between ingest and processing. Standard queue: at-least-once delivery, no ordering.
resource "aws_sqs_queue" "measurements" {
  name = "${var.project}-measurements"

  # How long a message stays hidden while the processor works on it. Must be at least the function
  # timeout (60 s), so a slow batch is not delivered twice in parallel; also the retry delay.
  visibility_timeout_seconds = 120
}
