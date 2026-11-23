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

output "load_balancer_ip" {
  description = "The external IP address of the meetings server load balancer."
  value       = module.lb_frontend.external_ip
}

output "database_credentials" {
  description = "A map of credential values for the created database"
  value = {
    "connection_name" = module.database.connection_name
    "username"        = module.database.database_user_name
    "password"        = module.database.database_user_password
  }
  sensitive = true
}

output "additional_databases" {
  description = "The names of the per-state databases created in the Cloud SQL instance"
  value       = local.additional_databases
}

output "openai_psp_storage_registration" {
  description = "The values to enter in the OpenAI console's Connect external storage form (GCP tab), or null when no OpenAI PSP project is configured."
  value = local.openai_psp_enabled ? {
    bucket_name                      = module.openai_psp_bucket[0].names[local.openai_psp_bucket_name]
    workload_identity_project_number = var.project_number
    workload_identity_pool_id        = local.openai_psp_pool_id
    workload_identity_provider_id    = local.openai_psp_provider_id
  } : null
}
