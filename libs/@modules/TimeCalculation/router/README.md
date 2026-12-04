# Time Calculation router

`~@modules/TimeCalculation/router` is the Time Calculation module's tRPC
router, mounted by the Modules server as `TimeCalculation`. Every procedure
serves the state named in the request's `TenantId` header, and those that read
the state's database open it through `~@modules/TimeCalculation/prisma`, so
Arizona and Nevada share one API and each state's pages call the same
procedures.

## States

`src/states.ts` lists the states the module serves, and each state's config
lives in its own `src/us_<state>/` folder. A config sets the staff route a
state user needs. Generic code never imports a `us_<state>` folder; ESLint
enforces this, and `src/states.ts` is the one exception.

Every procedure builds on `timeCalculationAccessProcedure` in
`src/procedures.ts`. It requires the `TenantId` header to name a served
state and requires a state user to hold that state's route (a Recidiviz user
needs none). `timeCalculationProcedure` adds that state's database as
`ctx.prisma`, opened only after those checks pass. US_AZ and US_NV are the
states today.

To add a state:

1. Add `src/us_<state>/config.ts` and register it in `src/states.ts`. If the
   state has resident pages, add its resident router in
   `src/us_<state>/residents.ts` and register it in
   `src/stateResidentRouters.ts`.
2. Add the state to the manifest's `enabledTenants` in `~module-registry`.
3. Ask the modules team for the `module-TimeCalculation-us_<state>` database
   and the `TIME_CALCULATION__US_<STATE>_DATABASE_URL` secret.

## Residents

`createResidentRouter` in `src/residents/` builds a state's
`searchResidents` and `getResident` procedures from the state's sort keys,
its zod schemas for a list row and a resident page, and a `ResidentSource`.
Every state shares the input checks, the paging, and the audit log line,
which names residents only by pseudonymized ID and the actor only by a hash
of their email. A state's router refuses a request whose `TenantId` header
names another state. The audit line records that refusal and a request for
an ID no resident has, as well as every read served.

Until a state's calculated dates are stored in its database, its source is
`createInMemoryResidentSource` over synthetic residents, so these procedures
run on `timeCalculationAccessProcedure` and open no database. Nevada's are in
`src/us_nv/fixtures/residents.ts` and serve as `TimeCalculation.usNv`.

`createGcsResidentSource` serves real residents before a state's database
exists. It reads one JSON file from GCS, shaped like
`{ "lastSyncedDate": "2026-11-29", "residents": [...] }` with each resident
matching the state's detail schema, and then searches, sorts, and pages it as
the in-memory source does. An engineer writes the file with the state's
calculation script in recidiviz-data and uploads it by hand. A new upload goes
live within a minute, since the source checks the object's generation at
most once a minute. The source fails closed: if the object is missing, isn't
JSON, fails the schema, or repeats a pseudonymized ID, every request errors
until a good file is uploaded, and the errors name paths in the file but
never its values.

Nevada uses it when `TIME_CALCULATION__US_NV_RESIDENTS_GCS_URI` names the
file, such as `gs://<bucket>/us_nv/residents.json`, and the fixtures when the
variable is unset, as in local development and tests. Staging and production
must set it; when `DEPLOY_ENV` is either one and the variable is unset,
Nevada's requests error instead of serving the fixtures. Before uploading a
file, check it against the schema the module serves it with:

```bash
nx validate-us-nv-residents-file @modules/TimeCalculation/router \
  --file=/path/to/residents.json
```

It prints the residents counted by calculation status, or each failing path
and how it failed, and exits 1 if the file is invalid. It never prints a
value from the file.

[docs/us_nv_residents_upload.md](docs/us_nv_residents_upload.md) covers
writing, uploading, and rolling back Nevada's file.

## Tests

```bash
nx test @modules/TimeCalculation/router
```

The procedure tests need no database. Every refusal happens before one is
opened, the access-only procedure never opens one, and the database procedure
that passes mocks the client.
