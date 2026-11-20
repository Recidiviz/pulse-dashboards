# Meetings app and server review checks

The root `REVIEW.md` sets what to report for Meetings changes. Check these for changes under `apps/@meetings/`.

- **Internal routes.** Fastify task routes in `apps/@meetings/server/` keep `authenticateInternalRequestPreHandlerFn`, and path params that end up in file paths go through `safePathSegmentSchema`.
- **PII.** Log lines, Sentry events, analytics events, and error messages carry pseudonymized IDs and record IDs, never names, emails, transcript text, or record contents.
- **Admin boundary.** Admin-only UI lives under `apps/@meetings/app/src/admin/`, not in `shared`, `entities`, `features`, or `widgets`, and admin actions run as the Recidiviz user, never as the impersonated staff member.
- **Existing code.** A new helper, hook, component, or type does not repeat one that already exists in `apps/@meetings/app/src/shared/`, `libs/@meetings/`, or the package being changed. Cite the existing one by `file:line`.
- **Best-effort steps.** A failure in a side step that runs after the main task, such as analytics or cleanup, must not fail or roll back the main task.
