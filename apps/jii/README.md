# apps/jii

This is the frontend for the Opportunities webapp for justice impacted individuals.

## Development

This app serves as the main entry point for the Opportunities development environment. Therefore running `nx dev jii` will start the dev servers for both the frontend and backend in `apps/@jii/server`. (There is virtually no functionality that's accessible by running just the frontend dev server on its own.)

### With staging data

`nx dev jii` lets you develop in a local frontend and backend against the staging database (via a CloudSQL proxy). This gets you fresh and real data, but can be subject to temporary outages when your local Prisma schema gets ahead of what's been deployed to staging.

This requires an active gcloud login because it relies on your local Application Default Credentials. To support this, the `dev` command will check this (and prompt you to reauth if necessary) before starting up, and watch your credential to prompt you for reauth when it expires (or respond to any manual reauth you may perform out-of-band). See the README in @jii/prisma for more detail on how this works.

### With local data

`nx offline jii` lets you to develop features in the database itself, or to develop against fixture data, in offline mode. In offline mode the app does not require authentication (it self-identifies as a fake user; see the `OfflineAuthHandler`) and it does not communicate with any external services; data is stored locally in databases run via docker in `@jii/prisma`.

**The offline database starts out empty and you will need to manually seed it with fixture data using `nx seed @jii/import`.** This is not run automatically when starting the server, but you can run it on demand for updated fixture data. The fixture data itself lives in `libs/@jii/fixtures`. This is the same fixture data that is used in deployments for the demo site and test accounts.

### Testing on older browsers

Most states reach this app through Edovo's tablet browser, which runs Chrome 100. Test anything that leans on newer browser features (like the fact sheet PDF viewer) in Chrome 100 before shipping.

Use a production build, not the dev server. The build rewrites newer CSS and JS so Chrome 100 can read it, but the dev server serves files as-is, so Chrome 100 will look broken there even when the deployed app is fine.

Chromium 100 has known security holes, so only use it for localhost. DO NOT log in to anything or browse other sites with it.

1. Download Chromium 100: `npx @puppeteer/browsers@2.11.0 install chromium@972765`
2. Start the backend: `nx offline @jii/server`
3. Build the frontend in offline mode, from `apps/jii`: `npx vite build --mode offline --outDir ../../dist/apps/jii-offline`
4. Serve the build, from `apps/jii`: `JII_BACKEND_PROXY_TARGET=http://localhost:4210 npx vite preview --mode offline --outDir ../../dist/apps/jii-offline`
5. Open the preview URL in the Chromium you downloaded in step 1

### Reentry features

Some states (e.g. Idaho) have integrated features shared with `apps/@reentry`; you will see them once you navigate to that state and select a resident from the search page. The Vite dev server includes proxy rules for communicating with the staging backend, so your dev environment will run against staging data for these features as well.

In Offline Mode, however, this app will instead send requests to your local backend dev server from `apps/@reentry/backend`, so you will need to be running that also to access those features. Refer to instructions in `apps/@reentry` for how to do that. The residents you can see in this app should also be present in the reentry development data, but they are kept in sync manually, so if people are missing you may need to add them to the BigQuery fixtures in `apps/@reentry/backend` (again, refer to instructions in that project about how to do this).
