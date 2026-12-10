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

module "cloud_run" {
  source = "../../vendor/cloud-run"

  service_name = "jii-proxy-server"
  location     = var.location
  project_id   = var.project_id

  containers = [
    {
      container_image = "${var.artifact_registry_repo}/jii-proxy-server:${var.server_version}"
      env_vars = [
        for key, value in var.env_vars : {
          name  = key
          value = value
        }
      ]
    }
  ]

  members = ["allUsers"] # allow unauthenticated access: https://cloud.google.com/run/docs/authenticating/public
  ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
}

moved {
  from = module.cloud-run
  to   = module.cloud_run
}

resource "google_project_service" "compute" {
  project            = var.project_id
  service            = "compute.googleapis.com"
  disable_on_destroy = false
}


data "google_secret_manager_secret_version" "edovo_ssl_certificate" {
  project = var.project_id
  secret  = "EDOVO_SSL_CERTIFICATE"
}

data "google_secret_manager_secret_version" "edovo_ssl_private_key" {
  project = var.project_id
  secret  = "EDOVO_SSL_PRIVATE_KEY"
}

resource "google_compute_ssl_certificate" "edovo_ssl" {
  project     = var.project_id
  name_prefix = "edovo-ssl-certificate-"
  private_key = data.google_secret_manager_secret_version.edovo_ssl_private_key.secret_data
  certificate = data.google_secret_manager_secret_version.edovo_ssl_certificate.secret_data

  lifecycle {
    create_before_destroy = true
  }
}


resource "google_compute_region_network_endpoint_group" "serverless_neg" {
  depends_on = [google_project_service.compute]

  name                  = "jii-proxy-neg"
  network_endpoint_type = "SERVERLESS"
  region                = var.location
  project               = var.project_id
  cloud_run {
    service = module.cloud_run.service_name
  }
}

# GovRAMP AC-17(2): without an SSL policy the HTTPS frontend uses GCP's default,
# which accepts TLS 1.0/1.1 handshakes.
resource "google_compute_ssl_policy" "restricted" {
  count      = var.min_tls_version == null ? 0 : 1
  depends_on = [google_project_service.compute]

  name            = "restricted-ssl-policy"
  project         = var.project_id
  profile         = "RESTRICTED"
  min_tls_version = var.min_tls_version
}

# GovRAMP CM-7(1): the Baseline Configuration Document says Cloud Armor covers
# public endpoints. A global backend service needs a global policy.
module "waf" {
  count  = var.waf_enabled ? 1 : 0
  source = "../../modules/waf-policy-global"

  name    = "jii-proxy-waf"
  project = var.project_id
  preview = var.waf_preview
}

module "load_balancer" {
  source = "../../vendor/lb-http"

  name    = "jii-proxy-lb"
  project = var.project_id

  backends = {
    default = {
      groups = [
        {
          group = google_compute_region_network_endpoint_group.serverless_neg.id
        }
      ]

      enable_cdn      = false
      protocol        = "HTTPS"
      security_policy = var.waf_enabled ? module.waf[0].id : null

      log_config = {
        enable      = true
        sample_rate = 1
      }
    }
  }

  ssl                             = true
  https_redirect                  = true
  ssl_policy                      = var.min_tls_version == null ? null : google_compute_ssl_policy.restricted[0].self_link
  ssl_certificates                = [google_compute_ssl_certificate.edovo_ssl.id]
  managed_ssl_certificate_domains = var.managed_certificate_domains
}

moved {
  from = module.load-balancer
  to   = module.load_balancer
}
