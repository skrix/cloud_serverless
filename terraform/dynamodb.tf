# Raw copy of every measurement, as the sensor sent it.
# The processed rows are in Aurora.

resource "aws_dynamodb_table" "raw_measurements" {
  name = "${var.project}-raw-measurements"

  # Partition key: all of a sensor's items are stored together.
  # Sort key: inside the partition, items are kept in time order.
  hash_key  = "sensor_id"
  range_key = "measured_at"

  attribute {
    name = "sensor_id"
    type = "S"
  }

  attribute {
    name = "measured_at"
    type = "S"
  }

  # On-demand: pay per request, nothing while idle.
  # No capacity to plan.
  billing_mode = "PAY_PER_REQUEST"
}

locals {
  # For the functions that use the table.
  raw_table_env = { RAW_TABLE = aws_dynamodb_table.raw_measurements.name }
}
