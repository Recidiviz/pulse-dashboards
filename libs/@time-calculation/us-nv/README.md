# @time-calculation/us-nv

The Nevada Time Comp pages, which show each resident's SB 413 dates beside
their pre-SB 413 dates. The staff app mounts `UsNvTimeCalculationRoutes`
under the shared `timeCalculation` route when the tenant is `US_NV`. The
pages are built from the shared pieces in `libs/@time-calculation/common`
and add Nevada's columns, info card, and date sections.

## How it reads data

The pages read through `useUsNvApiClient` in `src/client.ts`, which calls the
Time Calculation module's `usNv` procedures. Their types in `src/types.ts`
are inferred from the module's router, so a change to Nevada's schemas there
shows up here as type errors. Until calculated dates are stored in Postgres,
the module serves synthetic residents, so the pages need the module server
running and can't be used in offline mode.

## Tests, lint and typecheck

```bash
nx test @time-calculation/us-nv
nx lint @time-calculation/us-nv --fix
nx typecheck @time-calculation/us-nv
```
