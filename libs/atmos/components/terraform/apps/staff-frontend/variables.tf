variable "project_id" {
  type        = string
  description = "The project the staff frontend serving infrastructure is deployed to"
}

variable "environment" {
  type        = string
  description = "Environment label used in resource names (staging, production)"
}

variable "domain_names" {
  type        = list(string)
  description = <<-EOT
    Domains served by the load balancer. The first entry is the primary (used
    by the classic managed cert during the Certificate Manager migration);
    additional entries are added at cutover time (e.g., the real dashboard
    domain alongside the dashboard-cdn test domain).
  EOT

  validation {
    condition     = length(var.domain_names) > 0
    error_message = "At least one domain is required."
  }
}

variable "bucket_name" {
  type        = string
  description = "Name of the private GCS bucket that holds the built staff frontend"
}

variable "deployer_members" {
  type        = list(string)
  description = "IAM principals (e.g., user:..., serviceAccount:...) allowed to upload builds and invalidate the CDN cache"
  default     = []
}

variable "asset_retention_days" {
  type        = number
  description = <<-EOT
    Age (days) after which bucket objects are deleted. Deploys re-upload every
    file with `gcloud storage cp`, resetting object age, so only files dropped
    from the build drift past this and get cleaned up. NOTE: this makes the live
    site depend on deploying at least once per this many days.
  EOT
  default     = 30
}

variable "waf_enabled" {
  type        = bool
  description = "Attach a Cloud Armor policy (OWASP rules) to the load balancer shim backend service."
  default     = false
}

variable "waf_preview" {
  type        = bool
  description = "When true, the Cloud Armor rules only log what they would deny. Read the load balancer logs for false positives, then set false to enforce. Used only when waf_enabled is true."
  default     = true
}

variable "monitoring_enabled" {
  type        = bool
  default     = true
  description = "Create the alert notification channels in monitoring.tf."
}

variable "monitoring" {
  type = object({
    # Email recipient for empty-200 alerts.
    alert_email = optional(string, "alerts@recidiviz.org")
    # Shared "PagerDuty Alert Forwarder" Pub/Sub topic — CRITICAL alerts publish
    # here and a subscriber in that project forwards to PagerDuty. The project's
    # monitoring notification service agent needs roles/pubsub.publisher on it
    # (granted centrally on the shared topic, not in this component).
    pagerduty_forwarder_topic = optional(string, "projects/recidiviz-123/topics/cloud-monitoring-alerts-to-forward")
  })
  default     = {}
  description = "Alerting config: email recipient and the shared PagerDuty forwarder topic."
}
