# Shared by all Lambda functions: where their code is,
# the role trust policy, logging, access to the database.
# Each function's own file (ingest.tf, processor.tf, ...)
# builds its zip from an explicit list of files
# and adds its own permissions.

locals {
  functions_dir = "${path.module}/../functions"

  db_env = {
    DB_CLUSTER_ARN = aws_rds_cluster.main.arn
    DB_SECRET_ARN  = aws_rds_cluster.main.master_user_secret[0].secret_arn
    DB_NAME        = aws_rds_cluster.main.database_name
  }

  # Run SQL on this cluster through the Data API,
  # which signs in with the secret.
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
