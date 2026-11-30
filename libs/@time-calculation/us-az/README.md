# @time-calculation/us-az

The Arizona Time Comp pages. The staff app will mount this package's routes
under the shared `timeCalculation` route when the tenant is `US_AZ`; every
other tenant gets the shared page in `libs/time-calculation`. Today the
package holds the resident list as a bare list of names, wired into the staff
app. The docket-style table and a resident's page follow.

## How it reads data

The pages read through `UsAzApiClient` in `src/client.ts` and render what it
returns; they compute nothing. In offline mode that is the bundled synthetic
fixture, served with the same search, sort, and paging the module will apply.
Outside offline mode every request fails until the Time Calculation module's
router serves residents, so the pages show their error state rather than
fixture data. The record types in `src/types.ts` stand in for the router's
types until then.

## Tests, lint and typecheck

```bash
nx test @time-calculation/us-az
nx lint @time-calculation/us-az --fix
nx typecheck @time-calculation/us-az
```
