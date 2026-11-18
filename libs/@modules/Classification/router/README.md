# @modules/Classification/router

The Classification module saves classification forms completed in Recidiviz and serves them back for the Past classifications list and the read-only form view. The Modules server mounts it as `Classification`.

## Procedures

Every procedure requires a `StateCode` header and works on that state's own database. A state user's token must be for that state and grant the state config's `requiredRoute`. Recidiviz users may read in any state the module serves, but `complete` refuses them unless the server sets `CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES=true`, since saved forms are exported to ingest. Only staging and local servers set it.

- `listForResident({ personExternalId })`: the resident's completed classifications, newest first, with the fields the list shows.
- `getById({ id })`: one completed classification, including its `formData`.
- `complete({ ... })`: saves a completed classification. A completed classification is final, so this only inserts. The server sets the classification type and subtype from the opportunity type and takes `completedByEmail` from the token. Retrying with the same `idempotencyKey` and the same form returns the first row's id, and reusing it for a different form is a `CONFLICT`.

Each call logs one `Classification records accessed` line with the form ids and a hash of the caller's email. It never logs a person's id or any form contents.

## States

`src/states.ts` lists the states the module serves, and each state's config lives in its own `src/us_<state>/` folder. A config sets the route a state user needs, the state's levels, its score cap, any checks of its own in `validate`, and for each opportunity type the classification type and the zod schema for each `formSchemaVersion` of `formData`. Generic code never imports a `us_<state>` folder; ESLint enforces this, and `src/states.ts` is the one exception.

To add a state:

1. Add `src/us_<state>/config.ts` and register it in `src/states.ts`.
2. Add the state to `CLASSIFICATION_ENABLED_STATES` in `apps/@modules/server/scripts/migrate-dbs.sh` and to the manifest's `enabledTenants`. The script migrates each state's database by passing its URL as `DATABASE_URL`, which `prisma.config.ts` prefers over `CLASSIFICATION__US_MI_DATABASE_URL`.
3. Ask Cosmos for the `module-Classification-us_<state>` database and the `CLASSIFICATION__US_<STATE>_DATABASE_URL` secret.

## Tests

```bash
nx test @modules/Classification/router      # unit tests
nx test-db @modules/Classification/router   # database tests in __tests__/db/
```

`test-db` runs against the test database from `nx local-dbs @modules/Classification/prisma`. Apply the migrations first, from `libs/@modules/Classification/prisma`:

```bash
CLASSIFICATION__US_MI_DATABASE_URL=postgresql://postgres:postgres@localhost:6573/module-Classification-test yarn prisma migrate deploy
```

`CLASSIFICATION_TEST_DATABASE_URL` overrides the test database address. The tests ignore the shell's `CLASSIFICATION__US_MI_DATABASE_URL`, and `resetClassificationTables` refuses to run on a database whose name doesn't end in `-test`.
