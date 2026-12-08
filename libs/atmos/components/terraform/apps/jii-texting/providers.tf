terraform {
  required_version = "1.11.4"

  required_providers {
    sops = {
      source  = "carlpett/sops"
      version = "0.7.2"
    }

    google = {
      source  = "hashicorp/google"
      version = "6.50.0"
    }
  }
}
