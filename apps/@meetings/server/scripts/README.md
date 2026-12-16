# Meetings Server Scripts

## Reprocess Meeting with Uploaded Audio

This script allows you to manually trigger processing for a meeting, optionally with an uploaded audio file.
It can start processing at either step: `transcription` or `notetaking`. If no step is specified, it is inferred from the meeting's current processing status.

### Prerequisites

The prerequisites depend on which environment you're running against:

#### For Development (Local, `--configuration=dev`)

1. **Copy test data to local test bucket**

   Before running the script against development, ensure the audio file you want to process exists in your test bucket.

2. You can copy test data from the staging bucket using `gcloud storage`:

   ```bash
   # Copy test-data directory from staging to local test bucket
   gcloud storage cp --recursive gs://recidiviz-dashboard-staging-meetings-audio-data/test-data gs://recidiviz-dashboard-staging-NAME-meetings-test-bucket/test-data
   ```

#### For Staging/Production (Cloud)

1. **Authenticate with gcloud**

   ```bash
   gcloud auth login --update-adc
   gcloud config set project recidiviz-dashboard-staging
   ```

2. **Be eligible for the `pam-engineering` PAM entitlement** (`s-polaris@` or `s-doppler@`). The script requests a just-in-time grant itself; see below.

### Environment Variables

**Environment variables are automatically loaded from SOPS-encrypted files** when you run the nx target. You don't need to set them manually.

#### Development Variables

- `DATABASE_URL` - PostgreSQL connection string (single database)
- `REPROCESS_ENDPOINT_URL` - Local @meetings/server endpoint

#### Staging/Production Variables

- `REPROCESS_ENDPOINT_URL` - Deployed @meetings/server endpoint

### Usage

**Always use the Nx target** to run this script:

```bash
nx reprocess-meeting @meetings/server \
  --configuration=<dev|staging|production> \
  --meeting-id=<meeting-id> \
  --state-code=<state-code> \
  [--gcs-path=<gcs-path-from-bucket-root>] \
  [--step=<step>]
```

#### Parameters

- `--configuration` - Environment to use (`dev`, `staging`, or `production`)
- `--meeting-id` - The meeting ID to reprocess
- `--state-code` - State code (e.g., `US_ID`, `US_NE`)
- `--gcs-path` - (Optional) Path to the uploaded audio file (from bucket root, e.g., `gs://bucket/path/to/file.m4a` is `path/to/file.m4a`). When provided, the server updates `finalRecordingGCSPath` before queuing the task.
- `--step` - (Optional) Processing step to execute. If omitted, inferred from the meeting's current processing status.
  - `transcription` - Transcribe the meeting's recording (use this when you've uploaded a replacement file)
  - `notetaking` - Generate meeting notes from existing transcription

---

## Running Against Development

When running against development (local database and server), the script:

- Calls the local server endpoint without authentication
- Uses test data from the local test bucket

**Prerequisites:** Make sure you've copied test data to your local bucket (see Prerequisites section above).

### Development Examples

**Start transcription with uploaded audio file:**

```bash
nx reprocess-meeting @meetings/server \
  --configuration=dev \
  --meeting-id=abc123 \
  --state-code=US_NE \
  --gcs-path="test-data/final-audio.m4a" \
  --step=transcription
```

**Re-run notetaking only:**

```bash
nx reprocess-meeting @meetings/server \
  --configuration=dev \
  --meeting-id=abc123 \
  --state-code=US_NE \
  --gcs-path="test-data/final-audio.m4a" \
  --step=notetaking
```

---

## Running Against Staging/Production

When running against staging/production (cloud database and server), the script:

- Requests a just-in-time `pam-engineering` grant on the project (or reuses your active one), the same grant the deploy script requests, which includes Service Account Token Creator
- Uses your local `gcloud` credentials to impersonate the `meetings@` service account and get an ID token for the endpoint
- Calls the server endpoint with the token
- Uses data from the staging/production bucket

**Prerequisites:** See staging/production prerequisites above (gcloud auth).

### Staging/Production Examples

**Start transcription with uploaded audio file:**

```bash
nx reprocess-meeting @meetings/server \
  --configuration=staging \
  --meeting-id=abc123 \
  --state-code=US_NE \
  --gcs-path="path/to/final-audio.m4a" \
  --step=transcription
```

**Re-run notetaking only:**

```bash
nx reprocess-meeting @meetings/server \
  --configuration=staging \
  --meeting-id=abc123 \
  --state-code=US_NE \
  --gcs-path="path/to/final-audio.m4a" \
  --step=notetaking
```

### What the Script Does

The script behavior depends on the configuration:

#### Development Mode

1. **Decrypts SOPS environment files** to load development configuration
2. **Calls the local reprocess-meeting endpoint** (no authentication) with the provided arguments
3. The server updates `finalRecordingGCSPath` (if `--gcs-path` is provided) and queues the task

#### Staging/Production Mode

1. **Decrypts SOPS environment files** to load staging/production configuration
2. **Requests a `pam-engineering` PAM grant** on the project, or reuses your active one. A new grant takes about 30 seconds to activate and propagate.
3. **Impersonates the `meetings@` service account** with your local `gcloud` credentials to get an ID token for the endpoint
4. **Calls the reprocess-meeting endpoint** with the specified step and `gcsPath`
5. The server updates `finalRecordingGCSPath` (if `--gcs-path` is provided) and queues the task

### Expected Output

```
🎬 Meetings Audio Reprocessing Script

🔄 Triggering reprocess-meeting endpoint...
   Endpoint: https://...
   State Code: US_NE
   Meeting ID: abc123
   Step: transcription
   Running as meetings@recidiviz-dashboard-staging.iam.gserviceaccount.com
✅ Reprocess triggered successfully!
   Response: "Transcription task queued successfully."

🎉 All done! The transcription task has been queued.
   Monitor the meeting status in the database or logs.
```

### Troubleshooting

#### "Not authenticated with gcloud"

Run: `gcloud auth login`

#### "Permission 'iam.serviceAccounts.getOpenIdToken' denied"

The PAM grant didn't take effect, so you can't impersonate `meetings@`. Check the script's PAM output for a warning; you need to be in `s-polaris@` or `s-doppler@`. If the grant just activated, wait a minute and rerun.

#### "Failed to trigger reprocess: 401 Unauthorized"

The server only accepts ID tokens for the `meetings@` service account. Make sure your `gcloud` CLI and application default credentials are the same account:

```bash
gcloud auth login --update-adc
```

Then check server logs for more details.

### Next Steps

Follow the logs: <https://console.cloud.google.com/logs/query;duration=PT10M;query=resource.type%3D%22cloud_run_revision%22%0Aresource.labels.service_name%3D%22meetings-server%22%0A-protoPayload.@type%3D%22type.googleapis.com%2Fgoogle.cloud.audit.AuditLog%22?project=recidiviz-dashboard-staging>

---

## Delete Meeting SQL

Prints the SQL for deleting meetings, e.g. when a user wants a failed meeting removed so they can
re-upload a local copy. **It never connects to a database**: it prints SQL for you to run yourself
in a psql session on the state's database (via the Cloud SQL Auth Proxy).

### Usage

```bash
nx delete-meeting-sql @meetings/server \
  --args="--meeting-id <id> [<id> ...] --staff-email <email> [--commit]"
```

- `--meeting-id` - One or more meeting ids
- `--staff-email` - Owner of the meetings. Every `DELETE` also filters on this, so a mistyped id
  belonging to someone else matches nothing.
- `--commit` - End the transaction with `COMMIT`. Without it, the transaction ends in `ROLLBACK`.

### What it prints

1. **Inspect (read-only)**: the meetings with their transcription/utterance/action item counts,
   every foreign key pointing at `Meeting`, and a `gcloud storage rm` command for each meeting's
   recordings folder.
2. **Delete**: one transaction deleting `Utterance` → `Transcription` → `MeetingActionItem` →
   `Meeting` (the foreign keys do not cascade), then a check that no meetings remain.

`NotetakingPipelineRun`, `OutputVote`, and `NoteApproval` are left alone; they are kept as history
after a meeting is deleted. GCS recordings are not deleted unless you run the printed `gcloud`
commands; consider inspecting the chunks first (`inspect GCS` in the oncall dashboard) if the
failure isn't understood yet.

### Workflow

1. Run the script without `--commit` and run the inspect queries. Confirm one row per id, all owned
   by the right user.
2. Run the dry-run transaction and check each `DELETE` count against the inspect counts.
3. Re-run the script with `--commit` and run the transaction again.

---

## Meetings Oncall Dashboard

Serves a local dashboard of recent meetings for oncall debugging, with reprocessing and audio
re-upload actions.

### Prerequisites

1. **Authenticate with gcloud**

   ```bash
   gcloud auth login --update-adc
   ```

2. **Start the Cloud SQL Auth Proxy** and leave it running in another terminal.

   ```bash
   # staging:
   cloud-sql-proxy --port 5432 recidiviz-dashboard-staging:us-central1:meetings
   # or for production:
   cloud-sql-proxy --port 5432 recidiviz-dashboard-production:us-central1:meetings
   ```

   **Make sure `--configuration` matches the instance the proxy is pointed at.**

### Usage

```bash
nx meetings-oncall @meetings/server  # defaults to production
nx meetings-oncall @meetings/server --configuration=staging
```

The dashboard serves on `http://127.0.0.1:4321`

#### Parameters

Passed through `--args`, e.g. `--args="--limit=25 --user=someone@recidiviz.org"`:

- `--limit <n>` - How many meetings to show (default 10)
- `--meeting-id <id>` - Show only this meeting
- `--user <email>` - Show only meetings created by this staff email
- `--port <port>` - Port to serve on (default 4321)
- `--no-open` - Don't open a browser automatically

All three filters are also editable in the page itself, so you usually don't need the flags.

### Reprocessing actions

Each row has two step buttons (`transcription`, `notetaking`) and an
upload-and-reprocess control. Output from each action appears inline under the buttons.

The step buttons invoke the existing `reprocess-meeting`, so they request the same PAM grant:

```bash
nx reprocess-meeting @meetings/server --configuration=<same> \
  --meeting-id=<id> --state-code=<state> --step=<step> [--gcs-path=<path>]
```

**Upload + reprocess** writes the chosen audio file to
`<recordingsFolderPath>/reupload-<timestamp><ext>` in the meeting's own bucket, then queues
`transcription` against that path. It writes to a new object rather than overwriting the original
recording, so that stays recoverable — but note that the reprocess endpoint does update the
meeting's `finalRecordingGCSPath` to the new object.

### Restore case note action

Use this when a meeting finished processing but shows a blank or wrong case note because the
officer cleared or pasted over it. The generated note is still stored on the notetaking run's
`DRAFTING` agent execution, so no reprocess is needed.

Each row's `restore case note…` button opens a dialog with the note the app currently shows next to
the generated one. **Restore generated note** copies the generated note into `Meeting.caseNote` and
clears `caseNoteEditedAt`. Action items and staff feedback are left alone. The write is refused if
the officer has approved the case note, or if the meeting was regenerated or edited again after the
dialog loaded.

### Move meeting action

Use this when an officer recorded a meeting under the wrong client or resident. Each row's
`move…` button opens a dialog where you pick client or resident and enter the target's `personId`,
the number in the app's person URL. **Preview** shows the current and target person, the meeting's
processing status, and whether the officer edited or approved its notes.

**Move + regenerate notes** points the meeting at the target in one transaction, then reprocesses
`notetaking` so the case note and action items name the right person. The same transaction clears
the old case note, action items and staff feedback and marks the meeting queued, so nobody sees or
approves notes naming the old person, even if queueing fails. The officer's edits are lost, so check
with them first when the preview says the note was edited; `restore-case-note` can still bring back
the old generated note. The move is
refused if either note section is approved, if processing is still running, or if the meeting
changed after the preview loaded. Old notetaking runs and Label Studio tasks keep the previous
person.

### Delete action

Each row's `delete…` button opens a dialog with the SQL from `nx delete-meeting-sql` for that
meeting and its owner: the inspect queries, a dry-run transaction ending in `ROLLBACK`, and the
`COMMIT` version. **The dashboard never deletes anything itself**: copy the SQL into psql
against that state's database and follow the steps in the dialog.

### Diagnosing a failure

Expand a row with the `+` next to the meeting ID. The drawer holds three things:

**Links.** Sentry issue search on the `meetingId` tag, and Cloud Logging for the `meetings-server`
Cloud Run service windowed from 15 minutes before the meeting ended to two hours after.

\*\*Notetaking `errorDetails`

**The recordings folder.** Click `inspect GCS` to list every object under the meeting's
`recordingsFolderPath` with size, content type, and last-modified. Zero-byte objects and
non-audio objects are highlighted.

This is usually the fastest route to a cause, because **the recording survives a failure**: it
stays in the folder until the artifact cleanup job deletes it at the end of the state's audio
retention window.

The findings map to the failure modes in `findUploadedRecording`
(`libs/@meetings/tasks/src/utils.ts`) and the transcription providers:

| Finding                                   | Failure mode                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Folder is empty                           | `No audio files found to transcribe for meeting <id>`                                                                                                                           |
| No supported extension                    | `No audio files found to transcribe for meeting <id>`, since transcription skips non-audio objects                                                                              |
| More than one audio file, different sizes | `Manual stitching required for meeting <id>`; these are probably pieces from an app build older than the recording refactor, so join them in upload order and upload the result |
| Zero-byte object                          | ffprobe or the transcription providers cannot read it                                                                                                                           |
| **No `moov` atom**                        | the recording was interrupted before the index was written, and ffprobe reports `moov atom not found`                                                                           |
| Truncated box structure                   | the upload did not finish                                                                                                                                                       |
| Not readable as MP4                       | wrong container, or a corrupt write                                                                                                                                             |

### Troubleshooting

#### "Missing DATABASE_URL_TEMPLATE environment variable"

The env file for this target/configuration wasn't found or didn't decrypt. Check that
`env.meetings-oncall.<env>.enc.yaml` exists and that you're authenticated for SOPS
(`gcloud auth login --update-adc`).

#### Every state is skipped with a connection error

The Cloud SQL Auth Proxy isn't running, isn't listening on port 5432, or is pointed at a different
environment than `--configuration`. See Prerequisites.

#### "Forbidden: missing or bad dashboard token"

The token is regenerated on every run, so a tab from a previous run is stale. Open the URL the
script printed.

#### `EADDRINUSE` on startup

Another dashboard is still running, or something else holds the port. Use `--args="--port=4322"`.
