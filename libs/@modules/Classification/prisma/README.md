# @modules/Classification/prisma

The Prisma schema and client for the Classification module. Each state the module serves has its own database, `module-Classification-us_<state>`, so no model has a `stateCode` column. `getPrismaClient(stateCode)` reads only `CLASSIFICATION__<STATE>_DATABASE_URL` and throws when it is unset.

`ClassificationForm` holds one completed classification. Its typed columns are what the Past classifications list and the ingest export need. `formData` holds the snapshot the read-only view renders, and `formSchemaVersion` names its shape, which the router validates per state.

## Local databases

`nx local-dbs @modules/Classification/prisma` starts the dev database on port 6572 (`module-Classification`) and the test database on port 6573 (`module-Classification-test`).

To change the schema, edit `prisma/models/classification.prisma` and run `nx prisma-migrate @modules/Classification/prisma`. That target loads the Modules server's dev env, which must set `CLASSIFICATION__US_MI_DATABASE_URL=postgresql://postgres:postgres@localhost:6572/module-Classification`.
