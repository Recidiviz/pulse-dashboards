resource "google_service_account" "default" {
  account_id   = var.service_account_id
  display_name = "Service Account for running the server"
}

# Grant cloud run invoker so the service account can view Cloud Run services
resource "google_project_iam_member" "cloudrunviewer" {
  project = var.project_id
  role    = "roles/run.viewer"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant cloud run job executor so the service account can execute Cloud Run jobs with env variable overrides
resource "google_project_iam_member" "cloudrundjobexecutor" {
  project = var.project_id
  role    = "roles/run.jobsExecutorWithOverrides"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Workflows invoker so the service account can invoke Workflows
resource "google_project_iam_member" "workflowsinvoker" {
  project = var.project_id
  role    = "roles/workflows.invoker"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Eventarc eventReceiver so the service account can receive events
resource "google_project_iam_member" "eventarceventreceiver" {
  project = var.project_id
  role    = "roles/eventarc.eventReceiver"
  member  = "serviceAccount:${google_service_account.default.email}"
}

resource "google_project_iam_member" "logwriter" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Cloud SQL client so the service account can connect to Cloud SQL
resource "google_project_iam_member" "cloudsqlclient" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# service account for cloud sql CMEK encryption
resource "google_project_service_identity" "gcp_sa_cloud_run" {
  project  = var.project_id
  provider = google-beta
  service  = "run.googleapis.com"
}

# Grant Artifact Registry reader so the service account can read images
resource "google_project_iam_member" "artifactregistryreader" {
  project = var.artifact_registry_project_id
  role    = "roles/artifactregistry.reader"
  member  = "serviceAccount:${google_project_service_identity.gcp_sa_cloud_run.email}"
}

# Grant Firebase Admin so the service account can verify Firebase auth tokens
resource "google_project_iam_member" "firebaseauth" {
  project = var.firebase_auth_project_id
  role    = "roles/firebaseauth.admin"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# service account for cloud sql CMEK encryption
resource "google_project_service_identity" "gcp_sa_cloud_sql" {
  project  = var.project_id
  provider = google-beta
  service  = "sqladmin.googleapis.com"
}

# keyring for CMEK 
resource "google_kms_key_ring" "deploy_keyring" {
  project  = var.project_id
  provider = google-beta
  name     = var.deploy_keyring_name
  location = "us-central1"
}

# CMEK for the database
resource "google_kms_crypto_key" "cloud_sql_key" {
  provider = google-beta
  name     = "cloudsql"
  key_ring = google_kms_key_ring.deploy_keyring.id
  purpose  = "ENCRYPT_DECRYPT"
}

# CMEK for the ETL data GCS bucket
resource "google_kms_crypto_key" "etl_bucket_key" {
  provider = google-beta
  name     = "etl"
  key_ring = google_kms_key_ring.deploy_keyring.id
  purpose  = "ENCRYPT_DECRYPT"
}

# Grant SAs permission to use the database CMEK
resource "google_kms_crypto_key_iam_binding" "crypto_key" {
  provider      = google-beta
  crypto_key_id = google_kms_crypto_key.cloud_sql_key.id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"

  members = [
    "serviceAccount:${google_project_service_identity.gcp_sa_cloud_sql.email}",
  ]
}

# Grant the GCS service agent permission to use the GCS bucket CMEK
resource "google_kms_crypto_key_iam_binding" "gcs_sa_cmek_user" {
  provider      = google-beta
  crypto_key_id = google_kms_crypto_key.etl_bucket_key.id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"

  members = [
    "serviceAccount:service-${var.project_number}@gs-project-accounts.iam.gserviceaccount.com",
  ]
}

# enable admin api for running migration jobs
resource "google_project_service" "project" {
  project = var.project_id
  service = "sqladmin.googleapis.com"
}

# permissions to read the employee ACLs from GCS
resource "google_storage_bucket_iam_member" "acl_viewer" {
  bucket = data.dotenv.env.entries.RECIDIVIZ_ALLOWED_STATES_BUCKET_NAME
  role   = "roles/storage.objectViewer"
  member = "serviceAccount:${google_service_account.default.email}"
}

# Grant Cloud Storage Object User role to the service account 
# (read/write for accessing and archiving exports)
resource "google_project_iam_member" "storageobjectuser" {
  project = var.project_id
  role    = "roles/storage.objectUser"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# this name needs to match the name configured in recidiviz/metrics/export/export_config.py
# in the recidiviz-data repo
resource "google_pubsub_topic" "jii_export_success_topic" {
  name    = "jii_tablet_export_success"
  project = var.project_id
}

# Grant the Airflow service account in data platform project permission to publish Pub/Sub messages
resource "google_project_iam_member" "airflow_pubsub_publisher" {
  project = var.project_id
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:${var.data_platform_project_number}-compute@developer.gserviceaccount.com"
}

# Airflow entrypoint pods on the data platform's airflow-workloads cluster publish as
# this account instead of the Compute Engine default service account.
resource "google_project_iam_member" "airflow_workloads_pubsub_publisher" {
  project = var.project_id
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:airflow-workloads@${var.data_platform_project_id}.iam.gserviceaccount.com"
}
