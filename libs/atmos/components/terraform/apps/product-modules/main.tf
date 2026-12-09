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
data "dotenv" "env" {
  filename = "../../../../../../apps/@modules/server/.env.${var.deploy_environment}"
}

module "envs" {
  source      = "../../modules/sops-env"
  secrets_dir = "${path.module}/environments"
  environment = var.deploy_environment
  components  = ["server"]
}

locals {
  server_image_name = "product-modules-server"
  # migrations are packaged in the same image
  migrate_db_image_name = "product-modules-server"
  server_env_vars = sensitive(concat([
    for key, value in data.dotenv.env.entries : {
      value = value
      name  = key
    }],
    module.envs.env_vars_by_component["server"],
  ))
}

module "server" {
  source = "../../vendor/cloud-run"

  project_id      = var.project_id
  location        = var.location
  service_name    = var.server_name
  service_account = google_service_account.default.email

  ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  members = ["allUsers"] # allow unauthenticated access: https://cloud.google.com/run/docs/authenticating/public

  containers = [
    {
      container_image = "${var.artifact_registry_repo}/${local.server_image_name}:${var.server_container_version}"

      # Saved forms are exported to ingest, so only staging lets Recidiviz users save them.
      env_vars = concat(local.server_env_vars, [{
        name  = "CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES"
        value = tostring(var.deploy_environment == "staging")
      }])

      volume_mounts = [{
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }]

      resources = {
        limits = {
          cpu    = "1000m"
          memory = "2Gi"
        }
        cpu_idle = var.server_cpu_idle
      }
    }
  ]

  template_scaling = {
    min_instance_count = var.server_min_instance_count
  }

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
  }]
}

# Configure a job that will migrate the database schema
module "migrate_db_job" {
  source                        = "../../vendor/cloud-run-job-exec"
  exec                          = true
  name                          = var.migrate_db_job_name
  image                         = "${var.artifact_registry_repo}/${local.migrate_db_image_name}:${var.migrate_db_container_version}"
  project_id                    = var.project_id
  location                      = var.location
  env_vars                      = module.envs.env_vars_by_component["server"]
  cloud_run_deletion_protection = false
  service_account_email         = google_service_account.default.email
  container_command             = ["./scripts/migrate-dbs.sh"]

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
  }]

  volume_mounts = [{
    name       = "cloudsql"
    mount_path = "/cloudsql"
  }]
}
