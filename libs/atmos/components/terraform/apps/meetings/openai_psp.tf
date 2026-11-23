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

# Storage for OpenAI's Zero Data Retention with Private Safety Processing (PSP).
# With PSP on, OpenAI's automated safety checks write an encrypted record of each
# prompt and response they refer for review into this bucket, instead of keeping
# it on OpenAI's side.
# OpenAI reaches the bucket through the workload identity pool below, and only
# for the OpenAI projects listed in openai_psp_project_ids. Setup guide:
# https://developers.openai.com/api/docs/guides/private-safety-processing
#
# Terraform creates the GCP side only. Someone with OpenAI org owner access then
# registers the bucket on the OpenAI project's Data retention page, using the
# values in the openai_psp_storage_registration output.

locals {
  openai_psp_enabled     = length(var.openai_psp_project_ids) > 0
  openai_psp_bucket_name = "meetings-openai-psp"
  openai_psp_pool_id     = "openai-psp"
  openai_psp_provider_id = "openai-oidc"

  # The Google account that OpenAI's PSP service signs its ID tokens as. OpenAI
  # publishes this value in the setup guide; it is the same for every customer.
  openai_psp_google_subject = "112981926705442324573"
}

# Workload identity federation exchanges OpenAI's Google ID token through STS.
resource "google_project_service" "sts" {
  count = local.openai_psp_enabled ? 1 : 0

  project            = var.project_id
  service            = "sts.googleapis.com"
  disable_on_destroy = false
}

module "openai_psp_bucket" {
  source = "../../vendor/submodules/cloud-storage-bucket"

  count = local.openai_psp_enabled ? 1 : 0

  project_id               = var.project_id
  location                 = "US"
  prefix                   = var.project_id
  names                    = [local.openai_psp_bucket_name]
  storage_class            = "STANDARD"
  public_access_prevention = "enforced"

  # OpenAI writes every record under openai/ and expects GCS to delete it at 30
  # days. No other rule may delete these objects sooner. Soft delete is off so
  # a deleted record is gone at 30 days rather than kept 7 more.
  lifecycle_rules = [{
    action = {
      type = "Delete"
    }
    condition = {
      age            = "30"
      matches_prefix = "openai/"
    }
  }]
  soft_delete_policy = {
    (local.openai_psp_bucket_name) = { retention_duration_seconds = 0 }
  }
}

resource "google_iam_workload_identity_pool" "openai_psp" {
  count = local.openai_psp_enabled ? 1 : 0

  project                   = var.project_id
  workload_identity_pool_id = local.openai_psp_pool_id
  display_name              = "OpenAI PSP"
  description               = "OpenAI Private Safety Processing writes Meetings safety records to the meetings-openai-psp bucket"

  depends_on = [google_project_service.sts]
}

resource "google_iam_workload_identity_pool_provider" "openai_psp" {
  count = local.openai_psp_enabled ? 1 : 0

  project                            = var.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.openai_psp[0].workload_identity_pool_id
  workload_identity_pool_provider_id = local.openai_psp_provider_id
  display_name                       = "OpenAI Google OIDC"

  # OpenAI sets the token audience to the OpenAI project ID, so the
  # openai_project attribute tells the bucket binding which project is calling.
  attribute_mapping = {
    "google.subject"           = "assertion.sub"
    "attribute.openai_project" = "assertion.aud"
  }
  attribute_condition = "assertion.sub == '${local.openai_psp_google_subject}' && assertion.aud in [${join(", ", formatlist("'%s'", var.openai_psp_project_ids))}]"

  oidc {
    issuer_uri        = "https://accounts.google.com"
    allowed_audiences = var.openai_psp_project_ids
  }
}

resource "google_project_iam_custom_role" "openai_psp_storage" {
  count = local.openai_psp_enabled ? 1 : 0

  project     = var.project_id
  role_id     = "openaiPspStorage"
  title       = "OpenAI PSP storage"
  description = "The bucket and object permissions OpenAI Private Safety Processing needs to write, read back, and delete its records"
  permissions = [
    "storage.buckets.get",
    "storage.objects.create",
    "storage.objects.delete",
    "storage.objects.get",
  ]
}

resource "google_storage_bucket_iam_member" "openai_psp" {
  for_each = toset(var.openai_psp_project_ids)

  bucket = module.openai_psp_bucket[0].names[local.openai_psp_bucket_name]
  role   = google_project_iam_custom_role.openai_psp_storage[0].id
  member = "principalSet://iam.googleapis.com/projects/${var.project_number}/locations/global/workloadIdentityPools/${local.openai_psp_pool_id}/attribute.openai_project/${each.value}"

  depends_on = [google_iam_workload_identity_pool_provider.openai_psp]
}
