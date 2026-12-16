/**
 * Copyright 2023 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

resource "google_cloud_run_v2_job" "job" {
  name         = var.name
  project      = var.project_id
  location     = var.location
  launch_stage = var.launch_stage
  labels       = var.labels

  deletion_protection = var.cloud_run_deletion_protection

  template {
    labels      = var.labels
    parallelism = var.parallelism
    task_count  = var.task_count

    template {
      max_retries     = var.max_retries
      service_account = var.service_account_email
      timeout         = var.timeout

      containers {
        image   = var.image
        command = var.container_command
        args    = var.argument

        resources {
          limits = var.limits
        }

        dynamic "env" {
          for_each = var.env_vars
          content {
            name  = env.value["name"]
            value = env.value["value"]
          }
        }

        dynamic "env" {
          for_each = var.env_secret_vars
          content {
            name = env.value["name"]
            dynamic "value_source" {
              for_each = env.value.value_source
              content {
                secret_key_ref {
                  secret  = value_source.value.secret_key_ref["secret"]
                  version = value_source.value.secret_key_ref["version"]
                }
              }
            }
          }
        }

        dynamic "volume_mounts" {
          for_each = var.volume_mounts
          content {
            name       = volume_mounts.value["name"]
            mount_path = volume_mounts.value["mount_path"]
          }
        }
      }

      dynamic "volumes" {
        for_each = var.volumes
        content {
          name = volumes.value["name"]
          cloud_sql_instance {
            instances = volumes.value.cloud_sql_instance["instances"]
          }
        }
      }

      dynamic "vpc_access" {
        for_each = var.vpc_access
        content {
          connector = vpc_access.value["connector"]
          egress    = vpc_access.value["egress"]
          dynamic "network_interfaces" {
            for_each = vpc_access.value["network_interfaces"][*]
            content {
              network    = network_interfaces.value.network
              subnetwork = network_interfaces.value.subnetwork
              tags       = network_interfaces.value.tags
            }
          }
        }
      }
    }
  }
}

data "google_client_config" "default" {}

# Changes on every plan so that each apply replaces terracurl_request.run and
# starts a new job execution.
resource "terraform_data" "exec_trigger" {
  count            = var.exec ? 1 : 0
  triggers_replace = plantimestamp()
}

resource "terracurl_request" "run" {
  count  = var.exec ? 1 : 0
  name   = "exec-job"
  url    = "https://run.googleapis.com/v2/${google_cloud_run_v2_job.job.id}:run"
  method = "POST"
  # Write-only keeps the access token out of the plan and the resource's
  # attributes. terracurl 2.11.0 still copies these headers into the resource's
  # private state, so the token is not yet absent from the state file. The
  # provider rejects headers alongside headers_wo, so Content-Type goes here too.
  headers_wo = {
    Authorization = "Bearer ${data.google_client_config.default.access_token}"
    Content-Type  = "application/json"
  }
  headers_wo_version = 1
  response_codes     = [200]
  # The run response includes the execution's task template, env values included.
  response_sensitive = true
  skip_destroy       = true

  lifecycle {
    replace_triggered_by = [terraform_data.exec_trigger]
  }
}

# Forgets instances created by terracurl 1.x without destroying them. The 2.x
# state upgrade loses destroy_skip, so destroying one fails. Delete this block
# once every consuming stack has applied.
removed {
  from = terracurl_request.exec
  lifecycle {
    destroy = false
  }
}
