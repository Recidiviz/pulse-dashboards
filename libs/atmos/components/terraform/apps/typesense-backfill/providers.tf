# =============================================================================
# Provider config for the typesense-backfill Cloud Function.
# =============================================================================
terraform {
  required_version = "1.11.4"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "6.50.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "2.8.1"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
