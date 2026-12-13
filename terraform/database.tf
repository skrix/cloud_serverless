# Aurora Serverless v2 (PostgreSQL): scales with load and pauses to zero when idle.
# Reached through the Data API (HTTPS), so the functions need no network access to it.

resource "aws_rds_cluster" "main" {
  cluster_identifier = var.project
  engine             = "aurora-postgresql"
  engine_mode        = "provisioned" # Serverless v2 is a provisioned cluster with serverless instances
  engine_version     = var.aurora_version

  database_name   = "telemetry"
  master_username = "postgres"
  # Aurora generates the password and keeps it in Secrets Manager; it never appears in Terraform.
  # The Data API reads it from there for each call.
  manage_master_user_password = true

  enable_http_endpoint = true # the Data API

  serverlessv2_scaling_configuration {
    min_capacity             = 0 # pause when idle: no compute cost, only storage
    max_capacity             = 1 # 1 ACU ≈ 2 GB of memory: plenty for this load, caps the cost
    seconds_until_auto_pause = 300
  }

  storage_encrypted = true

  # Lab setup: shortest backup retention and no final snapshot, so destroy leaves nothing behind.
  backup_retention_period = 1
  skip_final_snapshot     = true
  deletion_protection     = false
  apply_immediately       = true
}

# The cluster's only instance: "db.serverless" makes it Serverless v2.
resource "aws_rds_cluster_instance" "main" {
  identifier         = "${var.project}-1"
  cluster_identifier = aws_rds_cluster.main.id
  instance_class     = "db.serverless"
  engine             = aws_rds_cluster.main.engine
  engine_version     = aws_rds_cluster.main.engine_version
}
