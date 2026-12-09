# Recidiviz - a data platform for criminal justice reform
# Copyright (C) 2026 Recidiviz, Inc.
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.
# =============================================================================

variable "project_id" {
  type        = string
  description = "The project that we are deploying the app to"
}

variable "location" {
  type        = string
  description = "The GCP location (us-east1, us-central1, etc) that we are deploying the service to"
}

variable "deploy_environment" {
  description = "Environment being deployed to. (staging/production)"
  type        = string
}

variable "server_name" {
  type        = string
  description = "The name of the cloud run instance"
  default     = "product-modules-server"
}

variable "server_min_instance_count" {
  type        = number
  description = "How many server instances Cloud Run keeps running. At 0 the server scales to zero after a quiet stretch. If the server needs to do any heavy work on the first request, this can lead to high latency."
  default     = 0
}

variable "server_cpu_idle" {
  type        = bool
  description = "Whether Cloud Run allocates the server's CPU only while it handles requests. When false, CPU stays allocated between requests and each instance is billed for its whole lifetime."
  default     = true
}

variable "artifact_registry_repo" {
  type        = string
  description = "Artifact Registry repository to use for product modules"
}

variable "artifact_registry_project_id" {
  type        = string
  description = "The project id the Artifact Registry repository is in"
}

variable "server_container_version" {
  type        = string
  description = "The version of the server image to deploy"
  default     = "latest"
}

variable "service_account_id" {
  type        = string
  description = "The name of the service account"
  default     = "product-modules"
}

variable "server_url" {
  type        = string
  description = "Public url of the modules server"
}

variable "waf_id" {
  type        = string
  description = "Identifier of the WAF policy to be used for the module server"
}

variable "sql_instance_name" {
  type        = string
  description = "The name of the SQL instance"
  default     = "product-modules"
}

variable "sql_base_secret_name" {
  type        = string
  description = "The name of the SQL secret prefixes"
  default     = "product_modules"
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

variable "migrate_db_job_name" {
  type        = string
  description = "The name of service where migrations will be run"
  default     = "product-modules-migrate-db"
}

variable "migrate_db_container_version" {
  type        = string
  description = "The name of service where migrations will be run"
  default     = "latest"
}

variable "classification_export_destinations" {
  description = "The data platform bucket each state's Classification database exports to every night, keyed by state code (e.g. US_MI). States not listed aren't exported."
  type        = map(string)
  default     = {}
}
