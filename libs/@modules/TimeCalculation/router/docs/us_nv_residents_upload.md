# Uploading Nevada's residents file

Nevada's Time Comp pages serve real residents from one JSON file in GCS until
Nevada's calculated dates are stored in its database. Nothing refreshes the
file on a schedule. An engineer reruns the calculation and uploads a new file
whenever we want new data in the pages. This page covers that, how to check it
went live, and how to roll back.

| Environment | Data from           | File                                                                                  |
| ----------- | ------------------- | ------------------------------------------------------------------------------------- |
| Staging     | `recidiviz-staging` | `gs://recidiviz-dashboard-staging-time-calculation-residents/us_nv/residents.json`    |
| Production  | `recidiviz-123`     | `gs://recidiviz-dashboard-production-time-calculation-residents/us_nv/residents.json` |

The file holds Nevada residents' names and NDOC IDs. Write it outside every
repository, never share or attach it, and once it's uploaded, delete any local
copies with iShredder per our security policy, found at go/local-pii-deletion.

## Before you start

- You need permission to write objects in the environment's dashboard project
  (`recidiviz-dashboard-staging` or `recidiviz-dashboard-production`), which
  engineers get through their project roles.
- Log in to gcloud with `gcloud auth login` and
  `gcloud auth application-default login`.

## 1. Write the file

From a recidiviz-data checkout, run the calculation against the environment's
data:

```bash
uv run python -m recidiviz.tools.time_calculation.us_nv.write_residents \
  --project-id recidiviz-staging \
  --output-path ~/us_nv_residents.json
```

Use `--project-id recidiviz-123` for a production upload. To try a sandbox's
views instead, add `--sandbox-dataset-prefix <prefix>`; never upload a file
written from a sandbox.

## 2. Validate it

Run the validator from the pulse-dashboards commit that's deployed to the
environment you're uploading to, not from `main`. The server checks the file
against its own deployed schema, so a file that passes on `main` can still fail
in an environment running an older release.

For production, that's the release version currently deployed, such as
`v5.342.2`. The most recent release version can be found in the #polaris Slack
channel or in [the Branches UI in Github](https://github.com/Recidiviz/pulse-dashboards/branches).

Check that release's tag out in its own worktree and install its dependencies,
replacing `<tag>` with the release version:

```bash
git fetch --tags origin
git worktree add ../pulse-dashboards-production <tag>
cd ../pulse-dashboards-production && yarn install
```

For staging, use the commit last deployed to staging, which is usually the tip
of `main` at the time of the deploy.

From that checkout, run:

```bash
nx validate-us-nv-residents-file @modules/TimeCalculation/router \
  --file=~/us_nv_residents.json
```

It prints the residents counted by calculation status. Check that the counts
look like the last upload's. If it reports problems instead, fix the script
or its data and write the file again; don't upload a file that fails. The
server rejects it anyway, and Nevada's pages show an error until a good file
replaces it.

## 3. Upload it

Staging:

```bash
gcloud storage cp ~/us_nv_residents.json \
  gs://recidiviz-dashboard-staging-time-calculation-residents/us_nv/residents.json \
  --content-type=application/json
```

Production:

```bash
gcloud storage cp ~/us_nv_residents.json \
  gs://recidiviz-dashboard-production-time-calculation-residents/us_nv/residents.json \
  --content-type=application/json
```

## 4. Check it went live

The server checks for a new upload at most once a minute. After a minute, open
Time Comp as a Nevada user and check that the "last synced" date matches the
file's `lastSyncedDate` and that a few residents' pages load.

Then delete any local copies of the file, including
`~/us_nv_residents.json`, with iShredder per our security policy, found
at go/local-pii-deletion. Don't use `rm`, which leaves the data recoverable on
disk.

## Rolling back

Each bucket keeps the last five versions of the file. List them with their
generations and upload times.

Staging:

```bash
gcloud storage ls --all-versions --long \
  gs://recidiviz-dashboard-staging-time-calculation-residents/us_nv/residents.json
```

Production:

```bash
gcloud storage ls --all-versions --long \
  gs://recidiviz-dashboard-production-time-calculation-residents/us_nv/residents.json
```

Copy the version you want back over the live file, using the generation
after the `#`.

Staging:

```bash
gcloud storage cp \
  "gs://recidiviz-dashboard-staging-time-calculation-residents/us_nv/residents.json#<generation>" \
  gs://recidiviz-dashboard-staging-time-calculation-residents/us_nv/residents.json
```

Production:

```bash
gcloud storage cp \
  "gs://recidiviz-dashboard-production-time-calculation-residents/us_nv/residents.json#<generation>" \
  gs://recidiviz-dashboard-production-time-calculation-residents/us_nv/residents.json
```

The server serves it within a minute.

## If Nevada's pages show an error

The server fails closed: when the file is missing, isn't JSON, fails the
schema, or repeats a pseudonymized ID, every Nevada request errors rather
than serving stale or synthetic data. The server's logs name the generation
and the failing paths. Roll back to the last good version, then validate the
new file locally to find the problem.
