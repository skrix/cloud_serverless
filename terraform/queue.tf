# Buffer between ingest and processing. Standard queue:
# at-least-once delivery, no ordering.
resource "aws_sqs_queue" "measurements" {
  name = "${var.project}-measurements"

  # How long a message stays hidden while the processor works on it.
  # Must be at least the function timeout (60 s),
  # so a slow batch is not delivered twice in parallel.
  # Also the retry delay.
  visibility_timeout_seconds = 120

  # A message the processor failed 3 times moves to the DLQ:
  # not lost, and not retried forever.
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.measurements_dlq.arn
    maxReceiveCount     = 3
  })
}

# Dead-letter queue: messages that could not be processed
# wait here for a person to look at them.
resource "aws_sqs_queue" "measurements_dlq" {
  name = "${var.project}-measurements-dlq"

  # The longest SQS allows:
  # two weeks to find the cause before a message is deleted.
  message_retention_seconds = 1209600
}

# Only the measurements queue may move its messages here.
resource "aws_sqs_queue_redrive_allow_policy" "measurements_dlq" {
  queue_url = aws_sqs_queue.measurements_dlq.id

  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.measurements.arn]
  })
}
