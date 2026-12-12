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
