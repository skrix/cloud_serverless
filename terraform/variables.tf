variable "region" {
  description = "AWS region for all resources"
  type        = string
  default     = "eu-north-1"
}

variable "project" {
  description = "Prefix for resource names, also set as the Project tag"
  type        = string
  default     = "iot-hub-serverless"
}

variable "budget_email" {
  description = "Where budget and dead-letter queue alerts are sent"
  type        = string
}

variable "budget_limit_usd" {
  description = "Monthly cost limit for the budget alerts"
  type        = number
  default     = 5
}

variable "aurora_version" {
  description = "Aurora PostgreSQL version; scaling to zero needs 16.3+, 15.7+, 14.12+ or 13.15+"
  type        = string
  default     = "18.6"
}
