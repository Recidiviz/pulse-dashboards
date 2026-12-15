# Counts GET requests the load balancer answered with a 200 and a body under
# 300 bytes. index.html, at about 1.6 KB, is the smallest file a deploy uploads,
# so a 200 that small means the load balancer served an empty page.
resource "google_logging_metric" "empty_200" {
  name   = "staff-frontend-empty-200-${var.environment}"
  filter = <<-EOT
    resource.type="http_load_balancer"
    resource.labels.url_map_name="${google_compute_url_map.frontend.name}"
    httpRequest.requestMethod="GET"
    httpRequest.status=200
    httpRequest.responseSize<300
  EOT

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
    unit        = "1"
  }
}

resource "google_monitoring_notification_channel" "email" {
  count = var.monitoring_enabled ? 1 : 0

  display_name = "Staff frontend CDN alerts (email)"
  type         = "email"

  labels = {
    email_address = var.monitoring.alert_email
  }
}

resource "google_monitoring_notification_channel" "pagerduty_forwarder" {
  count = var.monitoring_enabled ? 1 : 0

  display_name = "PagerDuty Alert Forwarder"
  type         = "pubsub"

  labels = {
    topic = var.monitoring.pagerduty_forwarder_topic
  }
}
