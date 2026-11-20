# Meetings library review checks

The root `REVIEW.md` sets what to report for Meetings changes. Check these for changes under `libs/@meetings/`.

- **Auth and state scoping.** New tRPC routes use `auth0Procedure` for user data, `adminProcedure` for admin routes, and `baseProcedure` only for data that needs no login. Each state has its own database, so user routes query through the `prisma` client on the context, and a route that reads one meeting or client checks that the caller has access to it. Admin routes that take states resolve them with `resolveRequestedStates`, which returns FORBIDDEN instead of dropping states silently.
- **App and server in sync.** A change to a tRPC route's input or output, a Prisma model, or a type in `libs/@meetings/trpc-types/` updates every caller in the same PR. Installed app builds keep calling the server until they pick up the next update, so a route change also has to work for them: new input fields are optional, and a field the released app sends or reads is not removed or renamed.
- **History.** Vote, approval, and review tables stay append-only, and a `schema.prisma` change ships with its migration in the same PR.
- **PII.** Log lines, Sentry events, audit lines, and error messages carry pseudonymized IDs and record IDs, never names, emails, transcript text, or record contents.
- **LLM calls.** New model calls go through Vertex AI, OpenAI calls keep the US endpoint, and a change to an evaluator prompt bumps `EVALUATOR_VERSION`.
- **Admin boundary.** Admin routes, services, and tasks live under the `admin/` folders in `libs/@meetings/trpc/src/routes/`, `libs/@meetings/trpc/src/services/`, and `libs/@meetings/tasks/src/`, and admin actions run as the Recidiviz user, never as the impersonated staff member.
- **Existing code.** A new helper, type, or query does not repeat one that already exists in `libs/@meetings/` or the package being changed. Cite the existing one by `file:line`.
- **Best-effort steps.** A failure in a side step that runs after the main task, such as analytics or cleanup, must not fail or roll back the main task.
