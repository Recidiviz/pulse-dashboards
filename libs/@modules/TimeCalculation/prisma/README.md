# Time Calculation Prisma

`~@modules/TimeCalculation/prisma` holds the Time Calculation module's
Prisma schema (`prisma/schema.prisma` plus one file per model under
`prisma/models/`), its migrations and `getPrismaClient`. Each state that
uses the module has its own database (`TIME_CALCULATION__<STATE>`), so no
table has a `stateCode` column. US_AZ and US_NV are the states today.

`getPrismaClient(stateCode)` returns the client for that state's database,
read from `TIME_CALCULATION__<STATE>_DATABASE_URL`. The state is required,
so a caller always names the state the user is authorized for. It throws,
naming the variable but never printing a URL, when that state's variable isn't
set.

## Data model

The schema has no models yet. The table design is still being settled, and
the first model lands with the first migration once it is. Add an ER diagram
here with that model, and update it in the same PR as any later model change.

## Local development

`nx local-dbs @modules/TimeCalculation/prisma` starts the dev and test
databases on ports 6582 and 6583. The dev instance holds one database per
state, `module-TimeCalculation-us_az` and `module-TimeCalculation-us_nv`;
`init/create-state-databases.sql` creates every state's but the first.
`nx prisma-migrate @modules/TimeCalculation/prisma --name "<change>"` writes
a migration against Arizona's. The deploy's migrate script, the Cloud SQL
databases, and their URL secrets are wired up in the PR that adds the first
model.
