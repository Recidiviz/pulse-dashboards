# Colorado Parole Board public hearing calendar

The public site for Colorado's Parole Board hearing calendar. It shows one published month per address
(`/2026-11`), read anonymously from the Modules server's `Calendar.usCo.paroleBoard.public.months.get`. The
screen itself is `PublicCalendarView` in `~@parole-board/common`; this app adds the routes, the data hook and
page counts.

## Run it

Start the Modules server (`nx dev @modules/server`, port 3022) with published months in its Calendar database,
then:

```bash
VITE_MODULE_BACKEND_URL=http://localhost:3022 nx serve @parole-board/us-co-public-calendar
```

The site opens on http://localhost:3060. Without `VITE_MODULE_BACKEND_URL` every request fails and the page shows
its load error.

| Variable                                              | What it does                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- |
| `VITE_MODULE_BACKEND_URL`                             | The Modules server's base URL, as in the staff app.                          |
| `VITE_US_CO_PUBLIC_CALENDAR_SEGMENT_WRITE_KEY`        | Segment's write key. Without it no page counts are sent.                     |
| `VITE_US_CO_PUBLIC_CALENDAR_SENTRY_DSN`               | Sentry's DSN. Without it no error reports are sent.                          |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_DOMAIN`             | The Auth0 tenant for the sign-in gate (staging builds only).                 |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_CLIENT_ID`          | The gate's Auth0 application. Without it the gate says sign-in isn't set up. |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_METADATA_NAMESPACE` | The prefix of the Auth0 claim holding the user's state code.                 |

Builds read these from SOPS-encrypted files, as public-pathways does. The `build` and `dev` targets wrap
`requires-sops-env:` targets, so `nx build -c staging` decrypts `env.staging.enc.yaml` and `nx dev` decrypts
`env.dev.enc.yaml`; a variable already set in the environment wins. A missing file is skipped, so the build still
runs without the values: every request fails and the gate says sign-in isn't set up. Edit a file with
`sops apps/@parole-board/us-co-public-calendar/env.staging.enc.yaml`.

`env.staging.enc.yaml` must hold:

| Key                                                   | Staging value                             |
| ----------------------------------------------------- | ----------------------------------------- |
| `VITE_MODULE_BACKEND_URL`                             | `https://modules-staging.recidiviz.org`   |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_DOMAIN`             | `recidiviz-dev.auth0.com`                 |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_CLIENT_ID`          | The staging Auth0 application's client id |
| `VITE_US_CO_PUBLIC_CALENDAR_AUTH0_METADATA_NAMESPACE` | `https://dashboard.recidiviz.org/`        |
| `VITE_US_CO_PUBLIC_CALENDAR_SEGMENT_WRITE_KEY`        | The staging Segment source's write key    |
| `VITE_US_CO_PUBLIC_CALENDAR_SENTRY_DSN`               | The site's Sentry project DSN             |

## Sign-in gate

Staging builds (`nx build -c staging`, which PR previews also use) put the page behind Auth0
(`src/auth/AuthGate.tsx`): a signed-out visitor goes to Auth0, and only users whose app_metadata state code is
RECIDIVIZ or US_CO see the calendar. Local dev (`nx dev`, `nx serve`) and production have no gate. The gate only
hides the page. `public.months.get` stays anonymous in every environment, and published months hold no personal
data, so anyone can still read staging's published months from the API.

## Hosting

Terraform in Recidiviz/recidiviz-data owns the hosting, as it does for NY's public pathways. Its stacks
`recidiviz/tools/deploy/atmos/stacks/us-co-pb-public-calendar-{stg,prod}.yaml` hold each environment's GCP project,
Firebase Hosting and site, the PR preview service account, and a load balancer in front of the site with a
Cloud Armor WAF and a TLS 1.2 minimum. This repo owns what gets served: the build,
`firebase.us-co-pb-public-calendar.json` and the deploys. `.firebaserc` names each project with an alias and maps
the `live` target to the project's default site.

| Environment | Firebase project                | Alias                                 | Load balancer host                                       | Sign-in gate |
| ----------- | ------------------------------- | ------------------------------------- | -------------------------------------------------------- | ------------ |
| Staging     | `us-co-pb-public-calendar-stg`  | `us-co-pb-public-calendar-staging`    | `https://us-co-pb-public-calendar-staging.recidiviz.org` | On           |
| Production  | `us-co-pb-public-calendar-prod` | `us-co-pb-public-calendar-production` | `https://us-co-pb-public-calendar.recidiviz.org`         | Off          |

The CDOC subdomain also points at the production load balancer. CDOC adds only an A record for the load balancer's
IP. The load balancer's Google-managed certificate covers the subdomain once it's in the certificate's domains and
that record resolves. Add the subdomain to the domains after CDOC's record is in place, because the replacement
certificate stays inactive until every domain on it points at the load balancer. Nobody adds a custom domain to the
Firebase site. As on NY, the `web.app` hosts (`https://us-co-pb-public-calendar-stg.web.app` and
`https://us-co-pb-public-calendar-prod.web.app`) stay reachable directly, without the WAF. In production, the page on
the direct host can't load calendar data, because production Modules' CORS origins leave that host out (see CORS
below).

**One checked-in hosting config.** `firebase.us-co-pb-public-calendar.json` at the repo root serves both projects
unchanged, as `firebase.public-pathways.json` does: one `live` target, the SPA rewrite and static headers. Its CSP
sets only `script-src 'self' https://cdn.segment.com`, `object-src 'none'`, `base-uri 'self'` and
`frame-ancestors 'self'`, so it names no per-environment origin. With no `default-src` or `connect-src`, the page's
requests to Modules and Segment and the staging Auth0 gate's requests and iframe aren't restricted, so the gate
still loads. Staging sends no `noindex` header.

- **Deploy by hand**, as public-pathways does: `nx deploy @parole-board/us-co-public-calendar` for staging, or
  `nx deploy @parole-board/us-co-public-calendar -c production`. It builds in that mode first, so you need
  decrypt access to the repo's SOPS key and deploy access to that Firebase project. Nothing
  deploys on merge.
- **PR previews.** A PR that changes the app or a library it uses gets a 7-day preview channel on the staging
  site, posted as a PR comment and deleted when the PR closes (`build_and_preview_us_co_public_calendar` in
  `.github/workflows/firebase-hosting-pull-request.yml`, cleanup in `firebase-channel-deletion.yml`). The jobs
  sign in with Workload Identity Federation as the service account named in the repo variable
  `US_CO_PUBLIC_CALENDAR_HOSTING_SERVICE_ACCOUNT`, and skip until it's set. The build decrypts
  `env.staging.enc.yaml` with the repo's SOPS key first. Previews read modules-staging, which has to
  list the preview origins in its CORS origins.
- **A preview from your machine:** `nx deploy-preview @parole-board/us-co-public-calendar -- <channel-id>`.

### Set up before the first deploy

- **SOPS env files.** Create `env.staging.enc.yaml` (the keys in the table above) and `env.production.enc.yaml`
  in this folder with `sops`. They use the repo's default key and feed only the Vite build. The production file
  holds `VITE_MODULE_BACKEND_URL` (`https://modules.recidiviz.org`),
  `VITE_US_CO_PUBLIC_CALENDAR_SEGMENT_WRITE_KEY` (the production Segment source's write key) and
  `VITE_US_CO_PUBLIC_CALENDAR_SENTRY_DSN`, and no Auth0 keys, since the gate is off in production.
- **Sentry project.** Create a Sentry project for the site and turn on "Prevent Storing of IP Addresses" in its
  security settings. Its DSN goes in both SOPS files as `VITE_US_CO_PUBLIC_CALENDAR_SENTRY_DSN`. Staging and
  production share the project and differ by environment.
- **PR previews.** Put the email of the preview service account that Terraform creates in the repo
  variable `US_CO_PUBLIC_CALENDAR_HOSTING_SERVICE_ACCOUNT`.
- **Auth0.** The staging Auth0 application must list `https://us-co-pb-public-calendar-staging.recidiviz.org` in its
  allowed callback, logout and web origin URLs, so the sign-in gate works on the load balancer host.
- **CORS.** Staging Modules' `CORS_ORIGINS` must allow `https://us-co-pb-public-calendar-staging.recidiviz.org`,
  `https://us-co-pb-public-calendar-stg.web.app` and its preview channels, which Firebase names
  `<site>--<channel>-<hash>.web.app`, so `https://us-co-pb-public-calendar-stg--*.web.app`. Production Modules must
  allow only `https://us-co-pb-public-calendar.recidiviz.org` and the CDOC subdomain. It leaves out
  `https://us-co-pb-public-calendar-prod.web.app` on purpose: a browser there gets the page but no calendar data,
  so visitors use the load balancer host, which has the WAF.

## How it works

- **Routes.** `/YYYY-MM` shows that month. The bare address asks for the landing month (the current month in
  Denver if it's published, else the nearest later one, else the nearest earlier one), then replaces its history
  entry with that month's address. When that read skipped an unpublished current month, the month page shows the
  read's `notPublishedYet` line ("November 2026 isn't published yet."). A malformed address shows "This month
  isn't available." without a request.
- **Data.** `usePublicMonth` (`src/api/usePublicMonth.ts`) loads a month with Suspense and checks it again every
  minute and on window focus. NOT_FOUND is never retried. On the first load it becomes the unavailable state;
  after a month has loaded it stays an error beside the last data, so the page can tell a month that went back to
  draft.
- **Page counts.** One Segment page event per month shown, named after the page's path and carrying the month
  (`null` on the landing page's empty state). Setup matches Public Pathways: default analytics.js persistence and
  context, and events are sent only in the `staging` and `production` modes (`src/analytics/pageCounts.ts`).
- **Error reports.** Uncaught errors, the app shell's render errors and failed Modules requests other than
  NOT_FOUND go to Sentry, tagged with the build mode as the environment. Each report keeps the error and its stack
  trace and drops the page URL, referrer, user agent, user and the breadcrumbs that hold a URL. There's no tracing,
  session replay or session tracking (`src/monitoring/errorReports.ts`).

## Checks

```bash
nx test @parole-board/us-co-public-calendar
nx lint @parole-board/us-co-public-calendar --fix
nx typecheck @parole-board/us-co-public-calendar
nx build @parole-board/us-co-public-calendar -c staging
```
