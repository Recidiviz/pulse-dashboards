# Parole Board calendar runbook

How to run, check and fix Colorado's Parole Board calendar: the editor screens in the staff app, the
`Calendar.usCo.paroleBoard` API on the Modules server, and the public hearing calendar site. It's for on-call
engineers and the calendar's engineering owner.

Publish-failure alerts aren't set up yet. They need Sentry on the Modules server first (CO-950), and CO-810 adds
them after that.

## Who owns what

| Piece                                                                           | Owner                                                    |
| ------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Modules server: Cloud Run, Cloud SQL, deploys, backups, ingress, uptime, Sentry | Cosmos                                                   |
| Calendar code: this router, `~@modules/Calendar/rules`, the Prisma library      | The Parole Board calendar engineering owner (FDE, US_CO) |
| Editor screens (`libs/@parole-board/us-co`) and the public site                 | The Parole Board calendar engineering owner              |
| What's on the calendar, and when months are published                           | Colorado's Calendar Unit (three editors)                 |
| Editor access (the `parole_publicCalendar` route in the Admin Panel)            | Recidiviz, on the Calendar Unit's request                |

Escalate Modules server outages, database access and restores to Cosmos. Everything about calendar behaviour
comes to the calendar's engineering owner.

## Where the pieces run

```mermaid
flowchart LR
  editor[Editors in the staff app] -->|Auth0 token, TenantId US_CO| lb[Load balancer and Cloud Armor]
  public[Public site visitors] -->|anonymous GET| lb
  lb --> run[Cloud Run product-modules-server]
  run --> db[(Cloud SQL product-modules, database module-Calendar-us_co)]
```

| Piece          | Where                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API            | The Calendar module's router on the Modules server, at `Calendar.usCo.paroleBoard.*`: `admin.*` for editors and the one anonymous read, `public.months.get`. Code in `libs/@modules/Calendar/router/src/us_co/parole_board`; Colorado's settings and entry types in `libs/@modules/Calendar/rules/src/us_co/parole_board`.                                                                |
| Modules server | `apps/@modules/server`, Cloud Run service `product-modules-server` in `us-central1`. Staging is `https://modules-staging.recidiviz.org` (project `recidiviz-dashboard-staging`); production is `https://modules.recidiviz.org` (project `recidiviz-dashboard-production`). Locally `nx dev @modules/server` serves on port 3022.                                                          |
| Database       | Colorado's own Calendar database, `CALENDAR__US_CO` in the code, which is the Postgres database `module-Calendar-us_co` on the Cloud SQL instance `product-modules`. Other modules have their own databases on that instance. Schema and migrations are in `libs/@modules/Calendar/prisma`.                                                                                               |
| Editor screens | Staff app, Parole > Public Calendar (`/parole/public-calendar`), behind the `usCoParolePublicCalendar` feature variant, which is on outside production. The UI comes from `libs/@parole-board/us-co`; the staff wrapper is in `apps/staff/src/core/PageParole/UsCo`. The month screens, Add month, Review & Publish and Edit month are all live.                                          |
| Public site    | `apps/@parole-board/us-co-public-calendar`, on Firebase Hosting in the projects `us-co-pb-public-calendar-stg` and `us-co-pb-public-calendar-prod`. It reads only `public.months.get`. The editor screens' View public page link reads the staff app's `VITE_US_CO_PUBLIC_CALENDAR_URL` and is hidden when that's unset. No staff build file sets it yet, so the link doesn't show today. |
| Edge           | The Modules load balancer uses the shared Cloud Armor policy `unified-product-waf`, which allows 100 requests a minute per IP and answers 429 past that.                                                                                                                                                                                                                                  |

## Publishing, Edit month, and what the public sees

A month is DRAFT or PUBLISHED. The public sees only PUBLISHED months, and sees their entries as they are now:
there's no snapshot. Each publish and Edit month writes a `CalendarMonthStatusEvent` row, which is the audit
trail.

- **Publish** (`admin.months.publish`). The editor opens Review & Publish, which loads `months.publishPreview`,
  ticks the confirmation and clicks Publish calendar. Publish checks the month is DRAFT and that its revision
  still matches the one the review showed, then sets PUBLISHED in one transaction. From then on the month is
  locked: every entry write gets PRECONDITION_FAILED. On any unexpected failure the transaction rolls back and the
  editor sees "[Month Year] wasn't published. The public calendar hasn't changed. Try again or contact Recidiviz
  support."
- **Edit month** (`admin.months.unpublish`). It's the only action on a published month. After the "Edit
  [Month Year]?" confirmation it sets the month back to DRAFT, which takes it off the public site at once and
  unlocks its entries. The admin shows a red DRAFT strip until the editor publishes again. There's no "undo":
  the editor fixes the month and publishes it again.
- **What the public sees.** `public.months.get` returns one PUBLISHED month's days, with only public entry types
  and no ids, emails or times, plus the nearest published months before and after it. Without a month it lands on
  the current month in America/Denver if that's published, else the nearest later one (with "[Month Year] isn't
  published yet."), else the nearest earlier one. With nothing published it returns null, and the site shows "No
  months have been published yet." A DRAFT or unknown month is NOT_FOUND, which the site shows as
  "This month isn't available." The site checks its month again every minute and on window focus. If a month a
  visitor already has open goes back to draft, the grid stays on screen greyed out under "[Month Year]'s calendar
  is being updated and is no longer live. Check back soon." until it's published again.
- **How fast a change reaches the public.** The server keeps no cache, so it answers with the month as it is now.
  A browser or CDN may hold a response for 30 seconds (`Cache-Control` max-age=30), and an open page polls once a
  minute. So allow about 90 seconds before treating a missing change as a problem.

## The public endpoint: caching, rate limit, CORS

| Setting         | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Cache-Control` | `public, max-age=30, s-maxage=30` on a successful unbatched read; `no-store` on errors, mutations and tRPC batches. The public site calls through `httpLink`, so each read is its own GET. The server keeps no cache of its own.                                                                                                                                                                                                                                             |
| Cloud Armor     | 100 requests a minute per IP across all instances, then 429 (`libs/atmos/components/terraform/modules/waf-policy`). It's the only rate limit; the server has none.                                                                                                                                                                                                                                                                                                           |
| CORS            | `CORS_ORIGINS` on the Modules server, set in `apps/@modules/server/.env.staging` and `.env.production`. It holds comma-separated origins, where `*` stands for one hostname label. Unset, the server allows only localhost origins outside production, and no cross-origin caller in production. It applies to every Modules route, so it must list the staff dashboard's origins and its preview-channel pattern as well as the public site's, or the editor screens break. |

### Environment variables

| Variable                                                                                                                                       | Where                     | Notes                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CALENDAR__US_CO_DATABASE_URL`                                                                                                                 | Modules server            | In SOPS for dev (`apps/@modules/server/env.dev.enc.yaml`) and for staging and production (`libs/atmos/components/terraform/apps/product-modules/environments`). Unset, every calendar call fails with an error naming the variable. |
| `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`                                                                                                               | Modules server            | The server won't start without them.                                                                                                                                                                                                |
| `CORS_ORIGINS`                                                                                                                                 | Modules server            | In the plain env files `apps/@modules/server/.env.staging` and `.env.production` (#16935), not SOPS. Unset, only localhost origins are allowed, and none in production.                                                             |
| `VITE_MODULE_BACKEND_URL`                                                                                                                      | Staff app and public site | In each app's SOPS build files. Without it every public site request fails.                                                                                                                                                         |
| `VITE_US_CO_PUBLIC_CALENDAR_URL`                                                                                                               | Staff app                 | The public site's origin, which the View public page link opens. Unset, or not an `https://` origin, the link is hidden. No staff build file sets it yet.                                                                           |
| `VITE_US_CO_PUBLIC_CALENDAR_SEGMENT_WRITE_KEY`                                                                                                 | Public site               | Without it the site sends no page counts.                                                                                                                                                                                           |
| `VITE_US_CO_PUBLIC_CALENDAR_SENTRY_DSN`                                                                                                        | Public site               | Without it the site sends no error reports.                                                                                                                                                                                         |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_DOMAIN`, `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_CLIENT_ID`, `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_METADATA_NAMESPACE` | Public site, staging only | The staging sign-in gate. Without the client id the gate says sign-in isn't set up. Production has no gate and no Auth0 keys.                                                                                                       |
| `CALENDAR_TEST_DATABASE_URL`                                                                                                                   | Router tests only         | Overrides the test database address. See the README.                                                                                                                                                                                |
| Sentry DSN                                                                                                                                     | Modules server            | None yet. The Modules server doesn't call `Sentry.init` (CO-950).                                                                                                                                                                   |

## Deploys and migrations

The calendar ships with the Modules server. Run `yarn deploy` and pick Modules Backend Services, which deploys to
staging and production.

Each deploy applies Terraform for `apps/product-modules`, which runs the Cloud Run job `product-modules-migrate-db`.
The job runs `apps/@modules/server/scripts/migrate-dbs.sh`, which runs `prisma migrate deploy` for each module and
state, Calendar for US_CO included. To run it again by hand:

```bash
gcloud run jobs execute product-modules-migrate-db \
  --region us-central1 --project recidiviz-dashboard-staging --wait
```

Migrations don't roll back. Rolling back means deploying the previous image, so any calendar schema or data change
must still work with the previous server.

## Seed data: run the SQL by hand

The `Calendar` row, its 2 resource types, 3 entry kinds, 37 hearing locations and 39 patterns ship as seed SQL in
`libs/@modules/Calendar/prisma/prisma/seeds`, not as migrations, so a deploy never runs them. Someone with
database access runs each file once per environment, after the migrations, against Colorado's Calendar database
only. Files run in name order. Each is one transaction and skips rows that already exist, so a re-run is safe; it
does insert again any of its rows deleted since. Never edit a file that has run in staging or production: a data
change is a new file.

Until the seed runs, every calendar call fails with INTERNAL_SERVER_ERROR "Calendar not found".

**Locally:**

```bash
nx local-dbs @modules/Calendar/prisma   # dev database on port 6562, test database on 6563
# Prisma reads prisma.config.ts from the current directory, so run it from the library
(cd libs/@modules/Calendar/prisma && \
  CALENDAR__US_CO_DATABASE_URL=postgresql://postgres:postgres@localhost:6562/module-Calendar \
  yarn prisma migrate deploy)
PGPASSWORD=postgres psql -h localhost -p 6562 -U postgres -d module-Calendar -v ON_ERROR_STOP=1 \
  -f libs/@modules/Calendar/prisma/prisma/seeds/20261030120000_us_co_parole_board_calendar.sql
```

**Staging or production.** Get a PAM grant for the project first, in either environment. Keep the connection
details in psql's environment, so no password or URL is printed or saved in shell history:

```bash
PROJECT=recidiviz-dashboard-staging
INSTANCE=$(gcloud secrets versions access latest --secret product_modules_cloudsql_instance_id --project $PROJECT)
cloud-sql-proxy "$INSTANCE" --port 5440 &

export PGHOST=127.0.0.1 PGPORT=5440 PGDATABASE=module-Calendar-us_co
export PGUSER=$(gcloud secrets versions access latest --secret product_modules_db_user --project $PROJECT)
export PGPASSWORD=$(gcloud secrets versions access latest --secret product_modules_db_password --project $PROJECT)
psql -v ON_ERROR_STOP=1 -f libs/@modules/Calendar/prisma/prisma/seeds/20261030120000_us_co_parole_board_calendar.sql

# When done
unset PGUSER PGPASSWORD
kill %1   # stops the proxy
```

If the proxy can't connect, ask Cosmos for the supported path rather than changing the instance's network settings.

**Check the seed** in the same psql session:

```sql
SELECT code, name FROM "Calendar";                       -- PAROLE_BOARD_PUBLIC
SELECT count(*) FROM "CalendarResource";                 -- 37
SELECT code FROM "CalendarEntryKind" ORDER BY "sortOrder"; -- HEARING, FULL_BOARD, BUSINESS_MEETING
SELECT count(*) FROM "CalendarEntryPattern";             -- 39 at version 1
```

Then open Parole > Public Calendar in the staff app as a Recidiviz user with the US_CO tenant. The Add month dialog
and the month grid load only when `admin.config.get` works, which needs the seed.

## Editor access

Editors need the `parole_publicCalendar` route set to true in the Admin Panel (the server reads its last segment,
`publicCalendar`, from the token's routes claim). Revoking is the same switch set to false. The route travels in
the Auth0 token, so a change takes effect when the user next signs in or their token refreshes, not right away.
Recidiviz users pass without the route, but only while acting in US_CO.

## Reading the logs

The Modules server logs to Cloud Logging under the Cloud Run service. Every failed tRPC call logs
`Error in tRPC handler on path '<path>'` with the error.

```bash
# Calendar errors in the last hour (use recidiviz-dashboard-production for production)
gcloud logging read \
  'resource.type="cloud_run_revision" AND resource.labels.service_name="product-modules-server" AND textPayload:"Error in tRPC handler" AND textPayload:"Calendar.usCo.paroleBoard"' \
  --project recidiviz-dashboard-staging --freshness 1h --limit 50

# Publishes and Edit months, with month id and revision only
gcloud logging read \
  'resource.labels.service_name="product-modules-server" AND ("Calendar month published" OR "Calendar month unpublished")' \
  --project recidiviz-dashboard-staging --freshness 1d

# Cloud Armor denials (429s and WAF blocks) at the load balancer
gcloud logging read \
  'resource.type="http_external_regional_lb_rule" AND jsonPayload.enforcedSecurityPolicy.outcome="DENY"' \
  --project recidiviz-dashboard-staging --freshness 1h --limit 50
```

To check the public read from outside:

```bash
# Landing month. The API uses superjson, so the input sits under "json", and it's required even when empty
curl -si --get https://modules-staging.recidiviz.org/Calendar.usCo.paroleBoard.public.months.get \
  --data-urlencode 'input={"json":{}}'
# One month
curl -si --get https://modules-staging.recidiviz.org/Calendar.usCo.paroleBoard.public.months.get \
  --data-urlencode 'input={"json":{"month":"2026-11"}}'
```

Look at the status, the `Cache-Control` header and the error message. Add `-H 'Origin: <site origin>'` to check
for `Access-Control-Allow-Origin`.

## Common failures

### By error code

| Code                  | Message                                                                                                    | What it means and what to do                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NOT_FOUND             | "This month isn't available."                                                                              | Public read of a month that isn't PUBLISHED, or doesn't exist. Expected after Edit month or for a month not yet published. Check the month's status (below).                                        |
| NOT_FOUND             | "That month no longer exists. Refresh…" or "This entry no longer exists…"                                  | The editor's screen names a month or entry the database doesn't have, for example an entry another editor deleted. Refreshing fixes it.                                                             |
| PRECONDITION_FAILED   | "[Month Year] is published. Click Edit month to change it."                                                | An entry write to a published, locked month. Usually a stale tab after another editor published. The editor clicks Edit month, makes the change and publishes again.                                |
| PRECONDITION_FAILED   | "[Month Year] is already published."                                                                       | Publish or the review on a month someone else already published. Nothing to fix.                                                                                                                    |
| PRECONDITION_FAILED   | "[Month Year] isn't on the public calendar."                                                               | Edit month on a month that's already DRAFT, usually because another editor clicked it first. Nothing to fix.                                                                                        |
| PRECONDITION_FAILED   | "[Month Year] has entries on holidays…"                                                                    | Only under a holiday policy of BLOCK. Colorado's is WARN, so seeing this means the settings in code changed.                                                                                        |
| CONFLICT              | "[Month Year] changed since you opened this review…"                                                       | The month's entries changed after the editor opened Review & Publish. They reopen the review, check the counts and publish again.                                                                   |
| CONFLICT              | "Someone else changed this entry…", "This month changed while you were saving…", "[Label] is already on …" | Two editors edited at once, or a duplicate add. Refresh and retry.                                                                                                                                  |
| CONFLICT              | "[Month Year] changed. Refresh to see the latest."                                                         | Edit month raced with another status change. Refresh.                                                                                                                                               |
| INTERNAL_SERVER_ERROR | "Calendar not found"                                                                                       | The seed hasn't run against this environment's database, or `CALENDAR__US_CO_DATABASE_URL` points at the wrong database. Run and check the seed.                                                    |
| INTERNAL_SERVER_ERROR | "Calendar settings are invalid"                                                                            | A `CalendarEntryKind` row has a code with no entry type in Colorado's code. The log line "Calendar kind has no entry type" names the kind code. Fix the data or the code; don't delete rows in use. |
| INTERNAL_SERVER_ERROR | "[Month Year] wasn't published. The public calendar hasn't changed…"                                       | Publish failed for an unexpected reason (database, connection). It rolled back. Read the error in the logs, fix the cause if it's ours, and have the editor retry.                                  |
| INTERNAL_SERVER_ERROR | "[Month Year] is still published. Try Edit month again…"                                                   | Edit month failed the same way. It rolled back, so the month is still public. Same steps.                                                                                                           |
| NOT_IMPLEMENTED (501) | "Calendar.usCo.paroleBoard.admin.patterns.update isn't implemented yet"                                    | The patterns editor isn't built, so this is the one stub left. Pattern changes ship as seed files (below).                                                                                          |
| TOO_MANY_REQUESTS     | (HTTP 429 from the load balancer)                                                                          | Cloud Armor's limit of 100 requests a minute per IP. The server has no rate limit of its own. Check the Cloud Armor log query above for the source IP.                                              |
| FORBIDDEN             | "Calendar access required"                                                                                 | The user lacks the `parole_publicCalendar` route, or was granted it after their last sign-in.                                                                                                       |
| FORBIDDEN             | "This calendar belongs to US_CO"                                                                           | The call carried another tenant's `TenantId` header, for example a Recidiviz user on another tenant. Switch to US_CO.                                                                               |
| BAD_REQUEST           | (no message)                                                                                               | The call left out the `TenantId: US_CO` header or sent it in the wrong form, such as `us_co`. The staff app sends it, so look for a caller outside the staff app.                                   |

The router's README has the full table of auth outcomes by caller.

### A stale tab

The admin checks its month again every 30 seconds and on window focus, so most stale tabs fix themselves. A tab
that acts before that gets PRECONDITION_FAILED or CONFLICT with a "Refresh" message, and nothing is written.
Tell the editor to refresh and try again. On the public site, a stale tab is normal: it catches up within a minute
of polling, or shows the "no longer live" banner if the month went back to draft.

### A month stuck in draft, or missing from the public site

1. Ask which month, and whether the editor saw an error. In the staff app, a red DRAFT strip on a month that was
   published before means someone clicked Edit month and hasn't published again.
2. Check the month's status and history in the database (read-only):

   ```sql
   SELECT year, month, status, revision, "updatedAt" FROM "CalendarMonth" ORDER BY year, month;

   SELECT e.type, e."fromStatus", e."toStatus", e.revision, e."createdAt"
   FROM "CalendarMonthStatusEvent" e
   JOIN "CalendarMonth" m ON m.id = e."monthId"
   WHERE m.year = 2026 AND m.month = 11
   ORDER BY e."createdAt";
   ```

3. If the month is PUBLISHED but the site doesn't show it, wait out the caching above, then `curl` the month. A
   200 from `curl` with a failing browser points at CORS (`CORS_ORIGINS` missing the site's origin) or the
   browser's cache.
4. If it's DRAFT, the fix is a publish from the staff app. If publish keeps failing with "wasn't published", read
   the logs for the cause.
5. Don't change `status` with SQL. An SQL edit skips the revision bump that guards concurrent edits, the status
   event that the audit trail and the published banner read. A Recidiviz user can publish from the staff app on the
   US_CO tenant, but the audit trail then records them as the publisher, so do it only when the Calendar Unit asks.

## Routine data changes

- **Holidays.** The calendar computes holidays with the date-holidays package for region `US-CO`. The list in
  `libs/@modules/Calendar/rules/src/holidays/dhrHolidays.ts` pins what DHR published, and a test fails if
  date-holidays disagrees. Each year, when DHR publishes the next fiscal year's holidays, extend that list and fix
  any mismatch. Governor's Holidays have no override, so editors move or delete the affected entries by hand.
- **Patterns and the Business Meeting.** The patterns editor isn't built, so a pattern change, including the
  Business Meeting's week, ships as a new seed file that adds a new pattern version. Run it as above.
- **Hearing locations.** Same: a new seed file.

## Database restore

Backups, point-in-time recovery and restores belong to the `product-modules` Cloud SQL instance, which Cosmos runs.
The calendar's data is in its own database, so a restore of `module-Calendar-us_co` leaves other modules alone.

1. Agree the restore time with Cosmos and the Calendar Unit. Cosmos runs the restore.
2. Afterwards, check the month list and each month's status, and that every PUBLISHED month's newest status
   event is PUBLISHED (the queries above).
3. Ask the Calendar Unit which entries changed after the restore point, and have them redo those changes. No copy
   of a published month is stored, so the database can't show what the public saw on a past date.

## Adding a state

A state's calendar is its own code plus rows in its own database. Add `us_xx/<calendar>` folders in
`libs/@modules/Calendar/rules/src` (settings, entry types) and `libs/@modules/Calendar/router/src` (procedures and
router), and mount the router in `src/router.ts`. Cosmos creates the database (add it to `additional_databases` in
`libs/atmos/components/terraform/apps/product-modules/database.tf`); add the state to `CALENDAR_ENABLED_STATES` in
`migrate-dbs.sh` and its `CALENDAR__<STATE>_DATABASE_URL` to SOPS for each environment. The Calendar library's
`prisma.config.ts` reads only `CALENDAR__US_CO_DATABASE_URL`, while `migrate-dbs.sh` passes each state's URL as
`DATABASE_URL`, so change the config to prefer `DATABASE_URL` first, or the new state's migration runs against
Colorado's database again. Write a seed file for its `Calendar` row and reference data, deploy, run the seed, and grant its editors the
calendar's editor route.

## Not set up yet

- **Publish-failure alerts.** Waiting on Sentry for the Modules server (CO-950). Then CO-810 tags publish and Edit
  month failures and adds a Sentry alert rule, whose link goes here.
- **Modules uptime check.** The Modules server has no `/health` route or uptime check. Until it has one, an outage
  shows as every calendar call failing. Check the Cloud Run service and its logs, then escalate to Cosmos.
- **The public site's CDOC custom domain** (CO-814). The rest of hosting is set up. The site runs in the Firebase
  projects `us-co-pb-public-calendar-stg` and `us-co-pb-public-calendar-prod`, behind a load balancer with Cloud
  Armor, and its Terraform lives in recidiviz-data. Staging sits behind an Auth0 sign-in, and only RECIDIVIZ and
  US_CO users see the page, so a sign-in prompt on staging is expected. The sign-in only hides the page.
  `public.months.get` stays anonymous everywhere, so the `curl` checks above work against staging without a token.
  The public site's README describes the sign-in and the deploys.

## Links

- [Spec D: domain model and rules](https://app.notion.com/p/3f37889f4d1981f0a989f535edf65e88)
- [RFC A: backend](https://app.notion.com/p/3f37889f4d19813d835ad3645c3e2d74)
- [RFC C: public site](https://app.notion.com/p/3f37889f4d1981db9c4bf6a75eb66d78)
- [Modules platform dependencies (CO-863)](https://linear.app/recidiviz/issue/CO-863)
- This library's [README](README.md), the [Calendar Prisma README](../prisma/README.md) and the public site's
  [README](../../../../apps/@parole-board/us-co-public-calendar/README.md)
