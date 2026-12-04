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

# The Time Calculation module serves each state's residents from a JSON file in
# this bucket, such as us_nv/residents.json, until the state's calculated dates
# are stored in its database. An engineer writes the file with the state's
# calculation script in recidiviz-data and uploads it by hand, using the write
# access their project roles already give them; the server reads whichever
# generation is current. See the router's README in
# libs/@modules/TimeCalculation/router.
#
# TODO(NV-157): Alert when the file goes stale. Nothing here can measure an
# object's age, so the server will log a warning when the file's
# lastSyncedDate is too old, and a log-based alert will fire on that warning.

locals {
  time_calculation_residents_bucket_name = "time-calculation-residents"
  # How many earlier uploads of a file to keep for rolling back. Older ones are
  # deleted, since every version holds person data.
  time_calculation_residents_versions_kept = 4
}

module "time_calculation_residents_bucket" {
  source = "../../vendor/submodules/cloud-storage-bucket"

  project_id               = var.project_id
  location                 = var.location
  prefix                   = var.project_id
  names                    = [local.time_calculation_residents_bucket_name]
  storage_class            = "STANDARD"
  public_access_prevention = "enforced"
  versioning = {
    (local.time_calculation_residents_bucket_name) = true
  }
  logging = {
    (local.time_calculation_residents_bucket_name) = { log_bucket = "${var.project_id}-gcs-object-logs" }
  }
  # Without this, GCS keeps each deleted version, and the person data in it,
  # for another 7 days. Versioning already covers rolling back.
  soft_delete_policy = {
    (local.time_calculation_residents_bucket_name) = { retention_duration_seconds = 0 }
  }
  lifecycle_rules = [{
    action = { type = "Delete" }
    condition = {
      with_state = "ARCHIVED"
      # GCS counts the live file among the newer versions, so this is one more
      # than the earlier uploads kept.
      num_newer_versions = tostring(local.time_calculation_residents_versions_kept + 1)
    }
  }]
  set_viewer_roles = true
  bucket_viewers = {
    (local.time_calculation_residents_bucket_name) = "serviceAccount:${google_service_account.default.email}"
  }
}
