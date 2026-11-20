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

variable "proxy_only_subnet_cidr" {
  type        = string
  description = "CIDR range for the regional managed proxy-only subnet. Must not overlap with 10.128.0.0/9 in auto-mode VPCs (prod). Staging uses a custom-mode VPC so 10.129.0.0/23 is valid there."
}

variable "firestore_read_alert" {
  type = object({
    # Fire when total Firestore document reads in one hour exceed this.
    threshold_per_hour = number
    # Email recipient for the alert.
    alert_email = optional(string, "alerts@recidiviz.org")
    # Slack channel inbound email address to also notify. null = alert_email only.
    slack_email_address = optional(string)
  })
  default     = null
  description = "Firestore read-frequency alert config. Leave null in projects without Firestore to skip the alert."
}
