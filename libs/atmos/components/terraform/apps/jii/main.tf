data "dotenv" "env" {
  filename = "../../../../../../apps/@jii/server/${var.server_env_filename}"
}

data "dotenv" "prisma_env" {
  filename = "../../../../../@jii/prisma/.env"
}

data "sops_file" "env_secrets" {
  source_file = "../../../../../../apps/@jii/server/${var.server_env_secrets_filename}"
}

data "sops_file" "program_secrets" {
  source_file = "../../../../../../apps/@jii/import/env.programs.enc.yaml"
}

data "sops_file" "secrets" {
  source_file = "../../secrets/sops/${var.secrets_filename}"
}


locals {
  # these correspond to the docker image tags specified in the project's container command
  server_image_name     = "jii-server"
  migrate_db_image_name = "jii-server"
  import_image_name     = "jii-data-import"
  import_job_memory_gib = 2

  secrets = yamldecode(data.sops_file.secrets.raw)

  # This powers both database configs and import jobs, which are separated by state
  enabled_state_dbs = split(",", data.dotenv.prisma_env.entries["ENABLED_STATE_DBS"])

  additional_database_names = flatten([for state_code in local.enabled_state_dbs : [state_code, "${state_code}_demo"]])

  import_state_codes = toset([for state_code in local.enabled_state_dbs : upper(state_code)])

  # This list needs to be marked as nonsensitive so it can be used in `for_each`
  # the keys are not sensitive, so it is fine if they end up in the Terraform resource names
  db_urls = nonsensitive({ for dbname in local.additional_database_names :
    # The values are sensitive so we want to omit them from the plans
    upper("DATABASE_URL_${dbname}") => sensitive("postgresql://${local.secrets.jii_db_user}:${local.secrets.jii_db_password}@localhost/${dbname}?host=/cloudsql/${var.project_id}:us-central1:${var.sql_instance_name}")
  })

  # This list needs to be marked as nonsensitive so it can be used in `for_each`
  # the keys are not sensitive, so it is fine if they end up in the Terraform resource names
  server_env_vars = nonsensitive([
    for key, value in merge(data.dotenv.env.entries, local.db_urls, yamldecode(data.sops_file.env_secrets.raw)) : {
      # The values may be sensitive so we want to omit them from the plans
      value = sensitive(value)
      name  = key
    }
  ])

  # This list needs to be marked as nonsensitive so it can be used in `for_each`
  # the keys are not sensitive, so it is fine if they end up in the Terraform resource names
  migrate_db_env_vars = nonsensitive([
    for key, value in merge(
      local.db_urls,
      { ENABLED_STATE_DBS = data.dotenv.prisma_env.entries["ENABLED_STATE_DBS"] }
      ) : {
      # The values are sensitive so we want to omit them from the plans
      value = sensitive(value)
      name  = key
    }
  ])

  # Each import job only needs its own state's (non-demo) DB URL.
  # this needs to be an array rather than a map like the other env objects
  # because the names are templated, which TFLint cannot handle in map form
  import_job_env_vars = { for state_code in local.import_state_codes : state_code => [
    {
      name  = "STATE_CODE"
      value = state_code
    },
    {
      name  = "DATABASE_URL_${state_code}"
      value = sensitive(local.db_urls["DATABASE_URL_${state_code}"])
    },
    {
      name  = "SENTRY_DSN"
      value = "https://15a3451c0249dd034129780d4f801daf@o432474.ingest.us.sentry.io/4511576564629504"
    },
    {
      name  = "SENTRY_ENV"
      value = var.sentry_env
    },
    {
      name  = "IMPORT_BUCKET_ID"
      value = module.gcs_bucket.names[var.etl_bucket_name]
    },
  ] }

  # This list needs to be marked as nonsensitive so it can be used in `for_each`
  # the keys are not sensitive, so it is fine if they end up in the Terraform resource names
  seed_job_env_vars = nonsensitive([
    for key, value in merge(
      local.db_urls,
      data.dotenv.prisma_env.entries,
      {
        SEED_DEMO = "true"
        # Fixture date-shifting uses the local calendar day of whatever process runs it,
        # so the day flips at this zone's midnight — 07:00 UTC. That lands safely after the
        # end of US business hours (when manual runs triggered by deployments are expected) 
        # and before the scheduled early-morning run configured below.
        TZ = "America/Phoenix"
      }
      ) : {
      # The values are sensitive so we want to omit them from the plans
      value = sensitive(value)
      name  = key
    }
  ])

  # Every state with a <STATE_CODE>_PROGRAM_CATALOG_SPREADSHEET_ID entry in the SOPS source
  # gets its own program catalog import job below. The script derives the same name.
  program_catalog_state_codes = toset([
    # key names themselves are not sensitive
    for key in nonsensitive(keys(yamldecode(data.sops_file.program_secrets.raw))) :
    regex("^(US_[A-Z]+)_PROGRAM_CATALOG_SPREADSHEET_ID$", key)[0]
    if can(regex("^(US_[A-Z]+)_PROGRAM_CATALOG_SPREADSHEET_ID$", key))
  ])

  # Each job only gets its own state's DB URL and spreadsheet ID;
  # this needs to be an array rather than a map like the other env objects
  #  because the names are templated, which TFLint cannot handle in map form
  program_catalog_job_env_vars = { for state_code in local.program_catalog_state_codes : state_code => [
    {
      name  = "STATE_CODE"
      value = state_code
    },
    {
      name  = "DATABASE_URL_${state_code}"
      value = sensitive(local.db_urls["DATABASE_URL_${state_code}"])
    },
    {
      # the job writes the same catalog to the demo DB
      name  = "DATABASE_URL_${state_code}_DEMO"
      value = sensitive(local.db_urls["DATABASE_URL_${state_code}_DEMO"])
    },
    {
      name  = "${state_code}_PROGRAM_CATALOG_SPREADSHEET_ID"
      value = sensitive(yamldecode(data.sops_file.program_secrets.raw)["${state_code}_PROGRAM_CATALOG_SPREADSHEET_ID"])
    },
  ] }

  # This list needs to be marked as nonsensitive so it can be used in `for_each`
  # the keys are not sensitive, so it is fine if they end up in the Terraform resource names
  rna_writeback_job_env_vars = nonsensitive([
    for key, value in merge(
      local.db_urls,
      yamldecode(data.sops_file.env_secrets.raw),
      {
        SENTRY_DSN = "https://9854b2227e71fa6bd5191e28c0e14320@o432474.ingest.us.sentry.io/4509159316979712"
        SENTRY_ENV = var.sentry_env
      }
      ) : {
      # The values are sensitive so we want to omit them from the plans
      value = sensitive(value)
      name  = key
    }
  ])
}

module "database" {
  source = "../../vendor/cloud-sql-instance"

  project_id                                    = var.project_id
  create_bigquery_connection                    = false
  instance_key                                  = var.sql_instance_name
  base_secret_name                              = var.sql_base_secret_name
  database_version                              = "POSTGRES_16"
  has_readonly_user                             = false
  availability_type                             = var.database_availability_type
  region                                        = "us-central1"
  zone                                          = "us-central1-f"
  secondary_zone                                = var.database_secondary_zone
  tier                                          = "db-custom-1-3840"
  additional_databases                          = local.additional_database_names
  private_network                               = var.private_network
  enable_private_path_for_google_cloud_services = var.private_network != null ? true : false
  encryption_key_id                             = google_kms_crypto_key.cloud_sql_key.id

  insights_config = {
    query_insights_enabled : true
    query_string_length : 1024
    record_application_tags : false
    record_client_address : false
  }
}

module "server" {
  source = "../../vendor/cloud-run"

  project_id      = var.project_id
  location        = var.location
  service_name    = var.server_name
  service_account = google_service_account.default.email

  containers = [
    {
      container_image = "${var.artifact_registry_repo}/${local.server_image_name}:${var.server_container_version}"

      env_vars = local.server_env_vars

      volume_mounts = [{
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }]
    }
  ]


  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
    }
  ]

  members = ["allUsers"] # allow unauthenticated access: https://cloud.google.com/run/docs/authenticating/public

  # Don't scale to zero; cold starts can be too slow for Auth0 actions and cause timeouts.
  # This mostly affects staging, prod virtually never scales down to zero anyway
  service_scaling = {
    min_instance_count = 1
  }
}

# Configure a job that will migrate the database schema
module "migrate_db_job" {
  source                        = "../../vendor/cloud-run-job-exec"
  exec                          = false # The deploy script runs this before the server
  name                          = var.migrate_db_name
  image                         = "${var.artifact_registry_repo}/${local.migrate_db_image_name}:${var.migrate_db_container_version}"
  project_id                    = var.project_id
  location                      = var.location
  env_vars                      = local.migrate_db_env_vars
  cloud_run_deletion_protection = false
  service_account_email         = google_service_account.default.email
  container_command             = ["./scripts/migrate-dbs.sh"]

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
    }
  ]

  volume_mounts = [{
    name       = "cloudsql"
    mount_path = "/cloudsql"
  }]
}

moved {
  from = module.migrate-db-job
  to   = module.migrate_db_job
}

module "gcs_bucket" {
  source = "../../vendor/submodules/cloud-storage-bucket"

  depends_on = [google_kms_crypto_key_iam_binding.gcs_sa_cmek_user]

  project_id = var.project_id
  location   = var.location
  prefix     = var.project_id
  names      = [var.etl_bucket_name, var.archive_bucket_name]
  versioning = {
    "jii-etl-data" = true
  }
  storage_class = "STANDARD"
  lifecycle_rules = [{
    action = {
      type = "Delete"
    }
    condition = {
      num_newer_versions = 3
    }
  }]
  set_admin_roles = true
  # The ETL data comes from the calc DAG, whose export pods run as the data platform
  # project's Compute Engine default service account on the Composer cluster and as
  # its airflow-workloads service account on the airflow-workloads cluster.
  bucket_admins = {
    jii-etl-data : join(",", [
      "serviceAccount:${var.project_number}-compute@developer.gserviceaccount.com",
      "serviceAccount:${var.data_platform_project_number}-compute@developer.gserviceaccount.com",
      "serviceAccount:airflow-workloads@${var.data_platform_project_id}.iam.gserviceaccount.com"
    ])
    jii-etl-data-archive : join(",", [
      "serviceAccount:${var.project_number}-compute@developer.gserviceaccount.com",
      "serviceAccount:${var.data_platform_project_number}-compute@developer.gserviceaccount.com",
      "serviceAccount:airflow-workloads@${var.data_platform_project_id}.iam.gserviceaccount.com"
    ])
  }

  set_viewer_roles = true
  bucket_viewers = {
    jii-etl-data : "serviceAccount:${var.project_number}-compute@developer.gserviceaccount.com"
    jii-etl-data-archive : "serviceAccount:${var.project_number}-compute@developer.gserviceaccount.com"
  }

  encryption_key_names = {
    jii-etl-data : google_kms_crypto_key.etl_bucket_key.id
    jii-etl-data-archive : google_kms_crypto_key.etl_bucket_key.id
  }
}


# One job per state that imports data from GCS to Postgres.
# We don't execute them on deploy - they will be run when the workflow is triggered
module "import_job" {
  source   = "../../vendor/cloud-run-job-exec"
  for_each = local.import_state_codes

  name                          = "${var.import_job_name}-${lower(replace(each.key, "_", "-"))}"
  image                         = "${var.artifact_registry_repo}/${local.import_image_name}:${var.import_job_container_version}"
  project_id                    = var.project_id
  location                      = var.location
  env_vars                      = local.import_job_env_vars[each.key]
  cloud_run_deletion_protection = false
  service_account_email         = google_service_account.default.email
  exec                          = false
  timeout                       = "3600s"
  max_retries                   = 1

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
  }]

  volume_mounts = [{
    name       = "cloudsql"
    mount_path = "/cloudsql"
  }]

  limits = {
    memory = "${local.import_job_memory_gib}Gi"
    cpu    = 2
  }
}

# Job that will seed the demo DBs
module "seed_job" {
  source = "../../vendor/cloud-run-job-exec"

  name = var.seed_job_name
  # note this shares an image with the import job, they are built from the same app
  image                         = "${var.artifact_registry_repo}/${local.import_image_name}:${var.seed_job_container_version}"
  project_id                    = var.project_id
  location                      = var.location
  env_vars                      = local.seed_job_env_vars
  cloud_run_deletion_protection = false
  service_account_email         = google_service_account.default.email
  exec                          = true
  timeout                       = "3600s"
  max_retries                   = 1
  container_command             = ["dumb-init", "node", "--import=extensionless/register", "seedDevData/main.js"]

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
  }]

  volume_mounts = [{
    name       = "cloudsql"
    mount_path = "/cloudsql"
  }]
}

# One job per state that imports its program catalog from Google Sheets into Postgres.
# Not run on deploy or on a schedule: execute it manually when the sheet changes.
module "program_catalog_job" {
  source   = "../../vendor/cloud-run-job-exec"
  for_each = local.program_catalog_state_codes

  name = "${var.program_catalog_job_name}-${lower(replace(each.key, "_", "-"))}"
  # note this shares an image with the import job, they are built from the same app
  image                         = "${var.artifact_registry_repo}/${local.import_image_name}:${var.program_catalog_job_container_version}"
  project_id                    = var.project_id
  location                      = var.location
  env_vars                      = local.program_catalog_job_env_vars[each.key]
  cloud_run_deletion_protection = false
  service_account_email         = google_service_account.default.email
  exec                          = false
  timeout                       = "600s"
  max_retries                   = 1
  container_command             = ["dumb-init", "node", "--import=extensionless/register", "programs/importFromSheet.js"]

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
  }]

  volume_mounts = [{
    name       = "cloudsql"
    mount_path = "/cloudsql"
  }]
}

# Reseeds the demo databases on a schedule, in addition to the run on each deploy above.
# Fixture dates are shifted relative to the date they are seeded, so without this they would
# drift further out of date the longer it has been since the last deploy.
resource "google_cloud_scheduler_job" "seed_job_scheduler" {
  name        = "seed_job_scheduler"
  description = "Triggers a reseed of the demo databases daily, to keep fixture dates current"
  # Reseed every morning so the data is fresh at the start of the workday.
  # This time is calibrated against the job's time zone (see env vars above) 
  # to ensure it lands on the correct calendar day and before business hours.
  # Be careful when changing it (especially to an earlier time) to avoid introducing
  # off-by-one errors to the shifted dates.
  schedule  = "0 7 * * *"
  time_zone = "US/Eastern"
  region    = var.location
  project   = var.project_id

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/${module.seed_job.id}:run"
    body        = base64encode("{}")

    headers = {
      "Content-Type" = "application/json"
    }

    oauth_token {
      service_account_email = google_service_account.default.email
    }
  }
}

# Configure a Google Workflow that is executed when a pubsub notification to the GCS
# bucket is triggered, which should happen on exports from BQ
module "handle_jii_gcs_upload" {
  source = "../../vendor/google-workflows-workflow"

  project_id            = var.project_id
  region                = var.location
  service_account_email = google_service_account.default.email
  workflow_name         = "handle-jii-upload-wf"
  workflow_trigger = {
    event_arc = {
      name                  = "handle-jii-upload-wf"
      service_account_email = google_service_account.default.email
      pubsub_topic_id       = google_pubsub_topic.jii_export_success_topic.id
      matching_criteria = [
        {
          attribute = "type"
          value     = "google.cloud.pubsub.topic.v1.messagePublished"
        }
      ]
    }
  }
  workflow_source = file("${path.module}/workflows/handle-jii-gcs-upload.workflows.yaml")
  env_vars = {
    PROJECT_ID        = var.project_id
    IMPORT_JOB_NAMES  = jsonencode({ for state_code, job in module.import_job : state_code => job.id })
    ARCHIVE_BUCKET_ID = module.gcs_bucket.names[var.archive_bucket_name]
    ETL_BUCKET_ID     = module.gcs_bucket.names[var.etl_bucket_name]
  }
}

module "archive_files_wf" {
  project_id            = var.project_id
  region                = var.location
  source                = "../../vendor/google-workflows-workflow"
  service_account_email = google_service_account.default.email
  workflow_name         = "archive-files"
  workflow_source       = file("${path.module}/../shared-infra/workflows/archive-files.workflows.yaml")
  workflow_description  = "Archives files from GCS bucket into an archive bucket with folders for each date"
}

# Job to run the RNA writeback script
# We don't execute it on deploy - it will be run when the scheduler triggers it
module "rna_writeback_job" {
  source                        = "../../vendor/cloud-run-job-exec"
  exec                          = false
  name                          = var.rna_writeback_job_name
  image                         = "${var.artifact_registry_repo}/${local.migrate_db_image_name}:${var.rna_writeback_job_container_version}"
  project_id                    = var.project_id
  location                      = var.location
  env_vars                      = local.rna_writeback_job_env_vars
  cloud_run_deletion_protection = false
  service_account_email         = google_service_account.default.email
  timeout                       = "1800s"
  max_retries                   = 1
  container_command             = ["dumb-init", "node", "--import=extensionless/register", "jobs/usNcRNAWriteback.js"]

  volumes = [{
    name = "cloudsql"
    cloud_sql_instance = {
      instances = [module.database.connection_name]
    }
  }]

  volume_mounts = [{
    name       = "cloudsql"
    mount_path = "/cloudsql"
  }]
}

# Schedules the RNA writeback job to run daily
resource "google_cloud_scheduler_job" "rna_writeback_scheduler" {
  name        = "rna_writeback_scheduler"
  description = "Triggers the RNA writeback script daily"
  schedule    = var.rna_writeback_schedule
  time_zone   = "US/Eastern"
  region      = var.location
  project     = var.project_id

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/${module.rna_writeback_job.id}:run"
    body        = base64encode("{}")

    headers = {
      "Content-Type" = "application/json"
    }

    oauth_token {
      service_account_email = google_service_account.default.email
    }
  }
}
