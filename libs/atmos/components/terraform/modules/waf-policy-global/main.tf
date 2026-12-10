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

# Global Cloud Armor policy for backend services behind a global external
# Application Load Balancer. The waf-policy module next to this one creates a
# regional policy, which cannot attach to a global backend service. Both modules
# use the same OWASP rule set, so keep them in step when one changes.
#
# Unlike waf-policy, this module has no per-IP rate limit. Callers that sit
# behind a few shared egress IPs (for example tablet fleets) would be throttled
# as one client.

locals {
  deny_403_rules = [
    {
      # 405 Method Not Allowed would be the semantically correct response, but Cloud Armor's
      # deny() action only supports 400/403/404/429/502, so 403 is the closest available option.
      priority    = 999
      description = "Block PURGE method (unauthenticated cache invalidation)"
      expression  = "request.method == \"PURGE\""
    },
    {
      priority    = 1000
      description = "SQL Injection"
      expression  = "evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 1, 'opt_out_rule_ids': ['owasp-crs-v030301-id942432-sqli', 'owasp-crs-v030301-id942100-sqli']})"
    },
    {
      priority    = 1001
      description = "Cross-site scripting"
      expression  = "evaluatePreconfiguredWaf('xss-v33-stable', {'sensitivity': 1})"
    },
    {
      priority    = 1002
      description = "Local file inclusion"
      expression  = "evaluatePreconfiguredWaf('lfi-v33-stable', {'sensitivity': 1})"
    },
    {
      priority    = 1003
      description = "Remote file inclusion"
      expression  = "evaluatePreconfiguredWaf('rfi-v33-stable', {'sensitivity': 2})"
    },
    {
      priority    = 1004
      description = "Remote code execution"
      expression  = "evaluatePreconfiguredWaf('rce-v33-stable', {'sensitivity': 3})"
    },
    {
      priority    = 1005
      description = "Method enforcement"
      expression  = "evaluatePreconfiguredWaf('methodenforcement-v33-stable', {'sensitivity': 1})"
    },
    {
      priority    = 1006
      description = "Scanner detection"
      expression  = "evaluatePreconfiguredWaf('scannerdetection-v33-stable', {'sensitivity': 1})"
    },
    {
      priority    = 1007
      description = "Protocol attack"
      expression  = "evaluatePreconfiguredWaf('protocolattack-v33-stable', {'sensitivity': 3})"
    },
    {
      priority    = 1008
      description = "PHP injection attack"
      expression  = "evaluatePreconfiguredWaf('php-v33-stable', {'sensitivity': 3})"
    },
    {
      priority    = 1009
      description = "Session fixation attack"
      expression  = "evaluatePreconfiguredWaf('sessionfixation-v33-stable', {'sensitivity': 1})"
    },
    {
      priority    = 1010
      description = "Java attack"
      expression  = "evaluatePreconfiguredWaf('java-v33-stable', {'sensitivity': 3})"
    },
    {
      priority    = 1011
      description = "NodeJS attack"
      expression  = "evaluatePreconfiguredWaf('nodejs-v33-stable', {'sensitivity': 1})"
    },
    {
      priority    = 1012
      description = "Newly discovered vulnerabilities"
      expression  = "evaluatePreconfiguredWaf('cve-canary', {'sensitivity': 4})"
    }
  ]
}

resource "google_compute_security_policy" "waf" {
  name    = var.name
  project = var.project
  type    = "CLOUD_ARMOR"

  advanced_options_config {
    json_parsing = "STANDARD"
    log_level    = "VERBOSE"
  }

  dynamic "rule" {
    for_each = local.deny_403_rules
    content {
      priority    = rule.value.priority
      action      = "deny(403)"
      description = rule.value.description
      # In preview, Cloud Armor logs the request it would deny and lets it through.
      preview = var.preview
      match {
        expr {
          expression = rule.value.expression
        }
      }
    }
  }

  rule {
    priority    = 2147483647
    action      = "allow"
    description = "Default rule, higher priority overrides it"
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
  }
}
