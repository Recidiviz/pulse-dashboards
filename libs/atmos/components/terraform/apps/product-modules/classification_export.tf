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

# Each night, every state in var.classification_export_destinations exports its
# Classification database to CSV in the export bucket below, then the workflow
# copies the file to that state's data platform bucket for raw data ingest.
# recidiviz-data grants the workflow's service account write access there.

locals {
  classification_export_bucket_name = "classification-exports"
  # Ingest reads the file under this name, so it must match the raw data file tag.
  classification_export_object = "recidiviz_classification_forms.csv"
  # Each query writes a header row so the file is never empty. Cloud SQL rejects a
  # query that does not start with SELECT, so keep comments out of these files.
  classification_export_queries = {
    US_MI = file("${path.module}/workflows/us_mi_classification_export.sql")
  }
  classification_export_enabled = length(var.classification_export_destinations) > 0
  # The instance runs one export at a time, so each state gets its own 15 minute slot.
  classification_export_crons = {
    for i, state in sort(keys(var.classification_export_destinations)) :
    state => "${i * 15 % 60} ${1 + floor(i / 4)} * * *"
  }
}

resource "google_service_account" "classification_export" {
  account_id   = "classification-export"
  display_name = "Classification export workflow"
  description  = "Runs the nightly export of completed classifications to the data platform's ingest buckets."
}

resource "google_project_iam_custom_role" "classification_exporter" {
  role_id     = "classificationExporter"
  title       = "Classification Exporter"
  description = "Start a Cloud SQL export and wait on its operation"
  permissions = [
    "cloudsql.instances.export",
    "cloudsql.instances.get",
  ]
}

resource "google_project_iam_member" "classification_exporter" {
  project = var.project_id
  role    = google_project_iam_custom_role.classification_exporter.id
  member  = "serviceAccount:${google_service_account.classification_export.email}"
}

resource "google_project_iam_member" "classification_export" {
  for_each = toset([
    "roles/logging.logWriter", # to write workflow logs
    "roles/workflows.invoker", # so the scheduler can start the workflow
  ])
  project = var.project_id
  role    = each.key
  member  = "serviceAccount:${google_service_account.classification_export.email}"
}

# Cloud SQL writes exports as the instance's own service account.
data "google_sql_database_instance" "product_modules" {
  name = module.database.instance_name
}

module "classification_export_bucket" {
  source = "../../vendor/submodules/cloud-storage-bucket"
  count  = local.classification_export_enabled ? 1 : 0

  project_id               = var.project_id
  location                 = var.location
  prefix                   = var.project_id
  names                    = [local.classification_export_bucket_name]
  storage_class            = "STANDARD"
  public_access_prevention = "enforced"
  logging = {
    (local.classification_export_bucket_name) = { log_bucket = "${var.project_id}-gcs-object-logs" }
  }
  # Exports hold person data and are copied right away, so keep them briefly.
  soft_delete_policy = {
    (local.classification_export_bucket_name) = { retention_duration_seconds = 0 }
  }
  lifecycle_rules = [{
    action    = { type = "Delete" }
    condition = { age = "3" }
  }]
  set_admin_roles = true
  bucket_admins = {
    (local.classification_export_bucket_name) = "serviceAccount:${data.google_sql_database_instance.product_modules.service_account_email_address}"
  }
  set_viewer_roles = true
  bucket_viewers = {
    (local.classification_export_bucket_name) = "serviceAccount:${google_service_account.classification_export.email}"
  }
}

module "classification_export" {
  source   = "../../vendor/google-workflows-workflow"
  for_each = var.classification_export_destinations

  project_id            = var.project_id
  region                = var.location
  service_account_email = google_service_account.classification_export.email
  workflow_name         = "classification-export-${lower(replace(each.key, "_", "-"))}"
  workflow_description  = "Exports ${each.key}'s completed classifications to the data platform for ingest."
  workflow_source       = file("${path.module}/workflows/classification-export.workflows.yaml")
  workflow_trigger = {
    cloud_scheduler = {
      name                  = "classification-export-${lower(replace(each.key, "_", "-"))}"
      cron                  = local.classification_export_crons[each.key]
      time_zone             = "America/Detroit"
      deadline              = "600s"
      service_account_email = google_service_account.classification_export.email
    }
  }
  env_vars = {
    PROJECT_ID        = var.project_id
    SQL_INSTANCE_NAME = module.database.instance_name
    DATABASE_NAME     = "module-Classification-${lower(each.key)}"
    SELECT_QUERY      = local.classification_export_queries[each.key]
    EXPORT_BUCKET     = module.classification_export_bucket[0].names[local.classification_export_bucket_name]
    OUTPUT_BUCKET     = each.value
    OUTPUT_OBJECT     = local.classification_export_object
  }
}
