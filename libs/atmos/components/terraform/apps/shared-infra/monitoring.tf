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

# Firestore read-frequency alert. Fires when the project's total Firestore
# document reads in an hour exceed var.firestore_read_alert.threshold_per_hour,
# which is set well above normal peak traffic so it only catches runaway reads
# (a client read loop, scraping, or a bad deploy). This also satisfies the
# SOC 2 control that Firestore read activity is monitored and alarmed.

locals {
  firestore_read_alert_count       = var.firestore_read_alert == null ? 0 : 1
  firestore_read_alert_slack_count = try(var.firestore_read_alert.slack_email_address, null) == null ? 0 : 1
}

resource "google_monitoring_notification_channel" "firestore_alerts_email" {
  count = local.firestore_read_alert_count

  project      = var.project_id
  display_name = "Firestore alerts (email)"
  type         = "email"
  labels = {
    email_address = var.firestore_read_alert.alert_email
  }
}

# Slack channels accept inbound email, so the Slack copy of the alert is just a
# second email channel pointed at the channel's Slack email address.
resource "google_monitoring_notification_channel" "firestore_alerts_slack" {
  count = local.firestore_read_alert_slack_count

  project      = var.project_id
  display_name = "aurora-alerts (Slack)"
  type         = "email"
  labels = {
    email_address = var.firestore_read_alert.slack_email_address
  }
}

resource "google_monitoring_alert_policy" "firestore_read_count_high" {
  count = local.firestore_read_alert_count

  project      = var.project_id
  display_name = "Firestore document reads high"
  combiner     = "OR"
  severity     = "WARNING"
  user_labels = {
    service    = "firestore"
    project_id = var.project_id
    severity   = "warning"
  }

  documentation {
    content   = "Firestore in ${var.project_id} served more than ${var.firestore_read_alert.threshold_per_hour} document reads in the last hour, well above normal peak traffic. Check the Firestore usage dashboard and Key Visualizer for the collections and clients driving the reads, and look for a client stuck in a read loop, a recent deploy, or unexpected access. This policy also covers the SOC 2 requirement that Firestore read activity is monitored and alarmed."
    mime_type = "text/markdown"
  }

  conditions {
    display_name = "Firestore document reads per hour"

    condition_threshold {
      filter          = "resource.type = \"firestore_instance\" AND metric.type = \"firestore.googleapis.com/document/read_count\""
      comparison      = "COMPARISON_GT"
      threshold_value = var.firestore_read_alert.threshold_per_hour
      duration        = "0s"

      aggregations {
        alignment_period     = "3600s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = concat(
    [google_monitoring_notification_channel.firestore_alerts_email[0].id],
    google_monitoring_notification_channel.firestore_alerts_slack[*].id,
  )

  alert_strategy {
    auto_close = "86400s"
  }
}
