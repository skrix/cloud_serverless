# Shared by the functions that use the database: how their code is packaged and what they may do.

locals {
  functions_dir = "${path.module}/../functions"

  # The files in each database function's zip: its own code plus the shared database client.
  db_function_files = {
    processor = [
      "lib/db.mjs",
      "processor/index.mjs",
      "processor/sensors.mjs",
    ]
    db-admin = [
      "lib/db.mjs",
      "db-admin/index.mjs",
      "db-admin/schema.sql",
    ]
  }
}

data "archive_file" "db_function" {
  for_each    = local.db_function_files
  type        = "zip"
  output_path = "${path.module}/build/${each.key}.zip"

  dynamic "source" {
    for_each = each.value
    content {
      content  = file("${local.functions_dir}/${source.value}")
      filename = source.value
    }
  }
}

locals {
  db_env = {
    DB_CLUSTER_ARN = aws_rds_cluster.main.arn
    DB_SECRET_ARN  = aws_rds_cluster.main.master_user_secret[0].secret_arn
    DB_NAME        = aws_rds_cluster.main.database_name
  }

  # Run SQL on this cluster through the Data API, which signs in with the secret.
  db_access_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "rds-data:ExecuteStatement"
        Resource = aws_rds_cluster.main.arn
      },
      {
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = aws_rds_cluster.main.master_user_secret[0].secret_arn
      },
    ]
  })

  lambda_assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })

  logs_policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}
