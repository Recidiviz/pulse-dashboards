# Recidiviz - a data platform for criminal justice reform
# Copyright (C) 2025 Recidiviz, Inc.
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

variable "artifact_registry_repo" {
  type        = string
  description = "Artifact Registry repository to use for nginx"
}

variable "server_version" {
  type        = string
  description = "The commit SHA tag of the image that we are deploying. The deploy script automatically sets this for you. If you're running Terraform by hand and not changing the image, use the SHA the service already runs."
}

variable "env_vars" {
  type        = map(string)
  description = "Environment variables"
  default     = {}
}

variable "managed_certificate_domains" {
  type        = list(string)
  description = "Domains that should have Google-managed SSL certs in the load balancer"
}

variable "min_tls_version" {
  type        = string
  description = "Minimum TLS version for the HTTPS frontend (e.g. TLS_1_2). When set, a RESTRICTED-profile SSL policy is created and attached to the load balancer; when null, the frontend uses GCP's default SSL policy, which accepts TLS 1.0."
  default     = null
}

variable "waf_enabled" {
  type        = bool
  description = "Attach a Cloud Armor policy (OWASP rules) to the load balancer backend."
  default     = false
}

variable "waf_preview" {
  type        = bool
  description = "When true, the Cloud Armor rules only log what they would deny. Read the load balancer logs for false positives, then set false to enforce. Used only when waf_enabled is true."
  default     = true
}
