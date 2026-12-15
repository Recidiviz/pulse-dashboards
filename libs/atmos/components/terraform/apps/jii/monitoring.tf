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
