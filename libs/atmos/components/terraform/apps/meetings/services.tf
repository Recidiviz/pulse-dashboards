# Create a service account
resource "google_service_account" "default" {
  account_id   = var.service_account_id
  display_name = "Meeting Assistant Service Account for data import and running the server"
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

resource "google_project_iam_member" "logwriter" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Workflows invoker so the service account can invoke Workflows
resource "google_project_iam_member" "workflowsinvoker" {
  project = var.project_id
  role    = "roles/workflows.invoker"
  member  = "serviceAccount:${google_service_account.default.email}"

  # Only create this resource if the import job is configured
  count = local.can_configure_import ? 1 : 0
}

# Grant Eventarc eventReceiver so the service account can receive events
resource "google_project_iam_member" "eventarceventreceiver" {
  project = var.project_id
  role    = "roles/eventarc.eventReceiver"
  member  = "serviceAccount:${google_service_account.default.email}"

  # Only create this resource if the import job is configured
  count = local.can_configure_import ? 1 : 0
}

# Grant Iam service account user so the service account can orchestrate the internal cloud run service accounts
resource "google_project_iam_member" "iamserviceaccountuser" {
  project = var.project_id
  role    = "roles/iam.serviceAccountUser"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Lets the service account act as itself, which Cloud Tasks requires when the
# server creates tasks with an OIDC token for this account. Every Cloud Run
# service, job, workflow and scheduler in this component runs as this account,
# so the grant is scoped to it rather than to every account in the project.
resource "google_service_account_iam_member" "self_service_account_user" {
  service_account_id = google_service_account.default.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.default.email}"
}

# Grant Cloud SQL client so the service account can connect to Cloud SQL
resource "google_project_iam_member" "cloudsqlclient" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Artifact Registry reader so the service account can read images
resource "google_project_iam_member" "artifactregistryreader" {
  project = var.artifact_registry_project_id
  role    = "roles/artifactregistry.reader"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Cloud Storage Object Viewer role to the service account can read objects
resource "google_project_iam_member" "storageobjectviewer" {
  project = var.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Service Account Token Creator so the service account can sign urls
resource "google_project_iam_member" "serviceaccounttokencreator" {
  project = var.project_id
  role    = "roles/iam.serviceAccountTokenCreator"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# V4 signed URLs for the audio bucket call signBlob as this account, which needs
# serviceAccountTokenCreator on itself. Scoped to the account it signs as.
resource "google_service_account_iam_member" "self_token_creator" {
  service_account_id = google_service_account.default.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.default.email}"
}

# The server mints Firebase custom tokens by signing as the Firebase Admin SDK
# account (firebaseAdmin serviceAccountId), so it needs serviceAccountTokenCreator
# on that one account.
resource "google_service_account_iam_member" "firebase_admin_token_creator" {
  service_account_id = "projects/${var.project_id}/serviceAccounts/${var.firebase_admin_service_account_email}"
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.default.email}"
}

# Grant object viewer role so the service account can read objects in the GCS bucket
resource "google_project_iam_member" "gcsbucketobjectviewer" {
  project = var.project_id
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:${google_service_account.default.email}"
}

resource "google_project_iam_member" "cloudtasksenqueuer" {
  project = var.project_id
  role    = "roles/cloudtasks.enqueuer"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Grant Vertex AI user so the service account can call Gemini on Vertex AI
resource "google_project_iam_member" "aiplatformuser" {
  project = var.project_id
  role    = "roles/aiplatform.user"
  member  = "serviceAccount:${google_service_account.default.email}"
}

# Vertex AI's service agent, which reads meeting audio from the audio bucket when
# a Gemini request passes it as a gs:// URI. This resource only returns the
# agent's email; Google creates the agent on the project's first Vertex call. In a
# project that has never called Vertex, make one Vertex request before applying,
# or the audio bucket binding in main.tf fails with "Service account ... does not
# exist".
resource "google_project_service_identity" "aiplatform" {
  project  = var.project_id
  provider = google-beta
  service  = "aiplatform.googleapis.com"
}

# Grant object creator role so the service account can write objects in the GCS bucket
resource "google_project_iam_member" "gcsbucketobjectcreator" {
  project = var.project_id
  role    = "roles/storage.objectCreator"
  member  = "serviceAccount:${google_service_account.default.email}"

  # Only create this resource if the import job is configured
  count = local.can_configure_import ? 1 : 0
}

resource "google_pubsub_topic" "meetings_export_success_topic" {
  name    = "meetings_export_success"
  project = var.project_id

  # Only create this resource if the import job is configured
  count = local.can_configure_import ? 1 : 0
}
