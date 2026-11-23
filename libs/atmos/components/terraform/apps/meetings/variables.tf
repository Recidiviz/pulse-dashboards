variable "project_id" {
  type        = string
  description = "The project that we are deploying the app to"
}

variable "project_number" {
  type        = string
  description = "The project number for the project we are deploying to"
}

variable "data_platform_project_number" {
  type        = string
  description = "The data platform project number for the equivalent project/env we are deploying to"
}

variable "data_platform_project_id" {
  type        = string
  description = "The data platform project id for the equivalent project/env we are deploying to"
}

variable "location" {
  type        = string
  description = "The GCP location (us-east1, us-central1, etc) that we are deploying the service to"
}

variable "configure_import" {
  type        = bool
  description = "Whether to include the import-related resources"
  default     = true
}

variable "sql_instance_name" {
  type        = string
  description = "The name of the SQL instance"
  default     = "meetings"
}

variable "sql_base_secret_name" {
  type        = string
  description = "The name of the SQL secret prefixes"
  default     = "meetings"
}

variable "database_availability_type" {
  type        = string
  description = "The availability type for the service"
  default     = null
}

variable "database_secondary_zone" {
  type        = string
  description = "The secondary zone for the service"
  default     = null
}

variable "private_network" {
  type        = string
  description = "(Optional) The private network to use for the SQL instance"
  default     = null
}

variable "server_name" {
  type        = string
  description = "The name of the SQL instance"
  default     = "meetings-server"
}

variable "artifact_registry_repo" {
  type        = string
  description = "Artifact Registry repository to use for Meeting Assistant"
}

variable "artifact_registry_project_id" {
  type        = string
  description = "The project id the Artifact Registry repository is in"
}

variable "server_container_version" {
  type        = string
  description = "The version tag of the image that will deployed for the server"
  default     = "latest"
}

variable "service_account_id" {
  type        = string
  description = "The name of the service account"
  default     = "meetings"
}

variable "firebase_admin_service_account_email" {
  type        = string
  description = "Email of the Firebase Admin SDK service account in this project that the server signs Firebase custom tokens as (FIREBASE_ADMIN_SERVICE_ACCOUNT_EMAIL)"
}

variable "environment" {
  type        = string
  description = "The environment name to load its corresponding environment file from ./secrets/ from"

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "ERROR: Valid values for 'environment' are \"staging\" and \"production\"!"
  }
}

variable "migrate_db_name" {
  type        = string
  description = "The name of the SQL instance"
  default     = "meetings-migrate-db"
}

variable "migrate_db_container_version" {
  type        = string
  description = "The version tag of the image that will be used for the database migration job"
  default     = "latest"
}

variable "import_container_version" {
  type        = string
  description = "The version tag of the image that will deployed for the import job"
  default     = "latest"
}

variable "meetings_bucket_cors_origins" {
  type        = list(string)
  description = "The list of allowed CORS origins for the meetings audio bucket"
}

variable "artifact_cleanup_container_version" {
  type        = string
  description = "The version tag of the image that will be used for the artifact cleanup job"
  default     = "latest"
}

variable "artifact_cleanup_schedule" {
  type        = string
  description = "Cron schedule for the artifact cleanup job (UTC)"
  default     = "0 2 * * *"
}

variable "seed_demo_container_version" {
  type        = string
  description = "The version tag of the image that will be used for the seed demo job"
  default     = "latest"
}

variable "domain_name" {
  type        = string
  description = "The domain name for the meetings server load balancer (e.g. meet-api.recidiviz.org)"
}

variable "waf_id" {
  type        = string
  description = "Identifier of the WAF policy to be used for the module server"
}

variable "private_vpc_egress" {
  type        = bool
  description = "Route this service's private-range egress through the project's default VPC (Direct VPC egress, PRIVATE_RANGES_ONLY). Internet-bound traffic is unchanged."
  default     = false
}

variable "database_public_ip_enabled" {
  type        = bool
  description = "Whether the SQL instance keeps a public IPv4 address. Only turn off after private_vpc_egress is validated for this service."
  default     = true
}

variable "openai_psp_project_ids" {
  type        = list(string)
  description = "OpenAI project IDs (proj_...) allowed to write Private Safety Processing records to this project's meetings-openai-psp bucket. When empty, none of the OpenAI PSP resources are created."
  default     = []

  validation {
    condition     = alltrue([for id in var.openai_psp_project_ids : can(regex("^proj_[A-Za-z0-9]+$", id))])
    error_message = "ERROR: Each OpenAI project ID must look like proj_ followed by letters and digits."
  }
}
