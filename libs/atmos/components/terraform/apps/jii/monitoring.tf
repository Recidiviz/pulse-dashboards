# Notification channels and alert policies for the JII app.

# Alerts published to this channel go to the shared PagerDuty Alert Forwarder topic, and
# a subscriber there sends them on to PagerDuty. This project's monitoring notification
# service agent needs roles/pubsub.publisher on that topic.
resource "google_monitoring_notification_channel" "pagerduty_forwarder" {
  project      = var.project_id
  display_name = "PagerDuty Alert Forwarder (JII)"
  type         = "pubsub"
  labels = {
    topic = var.pagerduty_forwarder_topic
  }
}

resource "google_monitoring_alert_policy" "import_memory_high" {
  project      = var.project_id
  display_name = "[JII][warning] Import memory usage exceeded 75%"
  combiner     = "OR"
  severity     = "WARNING"

  conditions {
    display_name = "High maxRSS in an import memory usage log"
    condition_matched_log {
      filter = join(" AND ", [
        "resource.type=\"cloud_run_job\"",
        "jsonPayload.msg=\"import memory usage\"",
        # Node reports maxRSS in KiB, so convert the limit from GiB before taking 75% of it.
        "jsonPayload.maxRSS>=${local.import_job_memory_gib * 1024 * 1024 * 0.75}",
      ])
    }
  }

  alert_strategy {
    notification_rate_limit {
      period = "3600s"
    }
    auto_close = "1800s"
  }

  notification_channels = [
    google_monitoring_notification_channel.pagerduty_forwarder.id,
  ]
}
