# Builds x64 and arm64 runner AMIs with Node, yarn, and this repo's npm
# dependencies preinstalled, on top of the RunsOn StepSecurity Ubuntu 24 images.
# Adapted from recidiviz-data's .github/runner_images and
# https://runs-on.com/guides/building-custom-ami-with-packer/
packer {
  required_plugins {
    amazon = {
      source  = "github.com/hashicorp/amazon"
      version = "~> 1"
    }
  }
}

# Any subnet in the RunsOn AWS account; Packer launches its build instances here.
variable "subnet_id" {
  type = string
}

# How Packer reaches the build instance over SSH. The workflow uses private_ip
# from a runner in the same VPC, so the connection never leaves it.
variable "ssh_interface" {
  type    = string
  default = "public_ip"
}

# The CIDRs the build instance's temporary security group admits on port 22.
# When empty, it admits only the caller's own public IP.
variable "ssh_source_cidrs" {
  type    = list(string)
  default = []
}

variable "region" {
  type    = string
  default = "us-east-2"
}

# The other regions with a RunsOn stack. Packer copies each AMI there under the
# same name, which runs-on.yml's wildcard lookup needs. Must not include
# var.region.
variable "ami_copy_regions" {
  type    = list(string)
  default = []
}

variable "image_name_prefix" {
  type    = string
  default = "pulse-node-deps"
}

variable "timestamp" {
  type    = string
  default = ""
}

# From scripts/deps-hash.sh. It ends the AMI name, so .github/runs-on.yml can
# select the newest image with a wildcard and jobs can tell whether the image's
# dependencies match their checkout.
variable "deps_hash" {
  type = string
}

# The contents of .nvmrc.
variable "node_version" {
  type = string
}

# A directory holding the files scripts/deps-hash.sh reads, at their repo paths.
variable "deps_inputs_dir" {
  type = string
}

# An access token for the StepSecurity npm registry, as in STEPSECURITY_NPM_TOKEN.
variable "npm_registry_token" {
  type      = string
  sensitive = true
}

locals {
  # The timestamp leads the name so the newest AMI is also the greatest name,
  # whichever of the two RunsOn uses to resolve a wildcard.
  ami_timestamp = var.timestamp != "" ? var.timestamp : formatdate("YYYY-MM-DD-hhmmss", timestamp())
  ami_tags = {
    DepsHash    = var.deps_hash
    NodeVersion = var.node_version
    BuiltFrom   = "pulse-dashboards/.github/runner_images/node-deps"
  }
}

data "amazon-ami" "runs-on-ami-x64" {
  filters = {
    name                = "runs-on-v2.2-ubuntu24-stepsecurity-x64-*"
    root-device-type    = "ebs"
    virtualization-type = "hvm"
  }
  most_recent = true
  owners      = ["135269210855"] # RunsOn
  region      = var.region
}

data "amazon-ami" "runs-on-ami-arm64" {
  filters = {
    name                = "runs-on-v2.2-ubuntu24-stepsecurity-arm64-*"
    root-device-type    = "ebs"
    virtualization-type = "hvm"
  }
  most_recent = true
  owners      = ["135269210855"] # RunsOn
  region      = var.region
}

source "amazon-ebs" "build-x64" {
  ami_name       = "x64-${var.image_name_prefix}-${local.ami_timestamp}-${var.deps_hash}"
  instance_type  = "m7i.2xlarge"
  region         = var.region
  ami_regions    = var.ami_copy_regions
  source_ami     = data.amazon-ami.runs-on-ami-x64.id
  ssh_username   = "ubuntu"
  subnet_id      = var.subnet_id
  user_data_file = "${path.root}/../scripts/user_data.sh"
  tags           = local.ami_tags
  # The RunsOn subnets don't assign public IPs, and the build instance needs
  # one for its own downloads. Packer SSHes to the address var.ssh_interface
  # names, and the temporary security group admits var.ssh_source_cidrs, or
  # the caller's own public IP when that's empty.
  associate_public_ip_address               = true
  ssh_interface                             = var.ssh_interface
  temporary_security_group_source_cidrs     = var.ssh_source_cidrs
  temporary_security_group_source_public_ip = length(var.ssh_source_cidrs) == 0
  # The base image's 30 GB root fills up during yarn install. This sets the
  # AMI's root volume size, and must stay below runs-on.yml's volume.
  launch_block_device_mappings {
    device_name           = "/dev/sda1"
    volume_size           = 60
    volume_type           = "gp3"
    delete_on_termination = true
  }
  # The AMI's first snapshot took over 20 minutes. Allow up to an hour before
  # Packer gives up, which would deregister the AMI.
  aws_polling {
    delay_seconds = 30
    max_attempts  = 120
  }
  # Require IMDSv2 (session tokens) on the build instance, and mark the AMI as
  # IMDSv2-only so instances launched from it default to the same.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }
  imds_support = "v2.0"
  # Names the temporary build instance and its resources so they're
  # identifiable while a build runs.
  run_tags = {
    Name = "packer-ami-build"
  }
}

source "amazon-ebs" "build-arm64" {
  ami_name       = "arm64-${var.image_name_prefix}-${local.ami_timestamp}-${var.deps_hash}"
  instance_type  = "m7g.2xlarge"
  region         = var.region
  ami_regions    = var.ami_copy_regions
  source_ami     = data.amazon-ami.runs-on-ami-arm64.id
  ssh_username   = "ubuntu"
  subnet_id      = var.subnet_id
  user_data_file = "${path.root}/../scripts/user_data.sh"
  tags           = local.ami_tags
  # The RunsOn subnets don't assign public IPs, and the build instance needs
  # one for its own downloads. Packer SSHes to the address var.ssh_interface
  # names, and the temporary security group admits var.ssh_source_cidrs, or
  # the caller's own public IP when that's empty.
  associate_public_ip_address               = true
  ssh_interface                             = var.ssh_interface
  temporary_security_group_source_cidrs     = var.ssh_source_cidrs
  temporary_security_group_source_public_ip = length(var.ssh_source_cidrs) == 0
  # The base image's 30 GB root fills up during yarn install. This sets the
  # AMI's root volume size, and must stay below runs-on.yml's volume.
  launch_block_device_mappings {
    device_name           = "/dev/sda1"
    volume_size           = 60
    volume_type           = "gp3"
    delete_on_termination = true
  }
  # The AMI's first snapshot took over 20 minutes. Allow up to an hour before
  # Packer gives up, which would deregister the AMI.
  aws_polling {
    delay_seconds = 30
    max_attempts  = 120
  }
  # Require IMDSv2 (session tokens) on the build instance, and mark the AMI as
  # IMDSv2-only so instances launched from it default to the same.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }
  imds_support = "v2.0"
  # Names the temporary build instance and its resources so they're
  # identifiable while a build runs.
  run_tags = {
    Name = "packer-ami-build"
  }
}

build {
  sources = ["source.amazon-ebs.build-x64", "source.amazon-ebs.build-arm64"]

  provisioner "shell" {
    inline = ["mkdir -p /tmp/deps-inputs"]
  }

  provisioner "file" {
    source      = "${var.deps_inputs_dir}/"
    destination = "/tmp/deps-inputs"
  }

  provisioner "shell" {
    # Packer passes these on the command line rather than in a file, so the
    # key is not left on the instance.
    environment_vars = [
      "NODE_VERSION=${var.node_version}",
      "ARCH=${source.name == "build-arm64" ? "arm64" : "x64"}",
      "INPUTS_DIR=/tmp/deps-inputs",
      "NPM_REGISTRY_TOKEN=${var.npm_registry_token}",
    ]
    script = "${path.root}/../scripts/provision.sh"
  }

  post-processor "manifest" {
    output     = "node-deps-build-manifest.json"
    strip_path = true
  }
}
