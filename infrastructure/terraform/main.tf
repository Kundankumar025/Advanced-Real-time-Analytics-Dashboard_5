terraform {
  required_version = ">= 1.6.0"
}

variable "region" {
  type    = string
  default = "us-central1"
}

variable "environment" {
  type    = string
  default = "production"
}

# Reference IaC definitions for Kubernetes cluster, cold archive bucket, and serverless ML trigger
locals {
  cluster_name = "analytics-platform-${var.environment}"
  archive_bucket = "analytics-cold-archive-${var.environment}"
}

output "cluster_name" {
  value = local.cluster_name
}

output "archive_bucket" {
  value = local.archive_bucket
}
