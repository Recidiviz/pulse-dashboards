# Time Calculation router

`~@modules/TimeCalculation/router` is the Time Calculation module's tRPC
router, mounted by the Modules server as `TimeCalculation`. Every procedure
works on the database of the state named in the request's `StateCode` header,
read through `~@modules/TimeCalculation/prisma`, so Arizona and Nevada share
one API and each state's pages call the same procedures.

## States

`src/states.ts` lists the states the module serves, and each state's config
lives in its own `src/us_<state>/` folder. A config sets the staff route a
state user needs. Generic code never imports a `us_<state>` folder; ESLint
enforces this, and `src/states.ts` is the one exception.

Every procedure builds on `timeCalculationProcedure` in `src/procedures.ts`.
It requires the `StateCode` header to name a served state, requires a state
user to hold that state's route (a Recidiviz user needs none), and then opens
that state's database as `ctx.prisma`. US_AZ and US_NV are the states today.

To add a state:

1. Add `src/us_<state>/config.ts` and register it in `src/states.ts`.
2. Add the state to the manifest's `enabledTenants` in `~module-registry`.
3. Ask the modules team for the `module-TimeCalculation-us_<state>` database
   and the `TIME_CALCULATION__US_<STATE>_DATABASE_URL` secret.

## Tests

```bash
nx test @modules/TimeCalculation/router
```

The procedure tests need no database: every refusal happens before one is
opened, and the one that passes mocks the client.
