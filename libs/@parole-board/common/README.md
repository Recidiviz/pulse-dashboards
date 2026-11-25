# @parole-board/common

Parole Board calendar code shared by every state: the `ParoleBoardHost` type and its provider, the calendar API client and data hooks, shared UI primitives, `CalendarGrid`, and test helpers. `PublicCalendarView` (CO-789) lands here too.

Import it as `~@parole-board/common`. Test helpers live behind their own alias, `~@parole-board/common/testing`, so they never ship in the main barrel.

## What goes here

- **`src/host/`**: `ParoleBoardHost`, `ParoleBoardHostProvider`, `useParoleBoardHost()` and `useHostLink()`, which returns the host app's `Link` (staff's keeps the `tenantId` in the URL) or react-router's.
- **`src/api/`**: the `CalendarTrpc` type, the data hooks, the error helpers and the API types (below).
- **`src/components/`**: shared UI primitives. Build each one by wrapping or composing `~design-system` parts (or `@recidiviz/design-system`, only for exports `~design-system` lacks). Never edit `libs/design-system` or `apps/staff` to get one. When a screen needs a staff component, such as `StatusMessage`, copy it here and note the copy in the PR.
- **`src/theme/`**: `semantics`, the colours, type, spacing and radius every Parole Board component uses. The names follow the Figma System v2 groups (text, icon, surface, border, action, status, radius) and every value aliases a `~design-system` token. Components read only `semantics`, never `palette` or a hex or rgb literal; a missing value becomes one new alias there, mapped to the nearest design-system token. Stand-ins for exports the design system lacks carry a `TODO(CO-935)`.
- **`src/CalendarGrid/`**: `CalendarGrid`, the month grid built on FullCalendar, with its types and date helpers (`toIsoDate`, `isInMonth`, `monthStartIso`, `weekStartsOnToFirstDay`).
- **`src/PublicCalendarView/`**: `PublicCalendarView`, the public site's month screen, with `PublicCalendarSkeleton` and `PublicCalendarLoadError` for the app shell's `SuspenseBoundary` (`fallback` and `renderError`). It takes the public read's month as props and fetches nothing.
- **`src/loading/`**: `SuspenseBoundary`, the skeleton primitives (`Skeleton`, `SkeletonText`, `SkeletonGroup`), `AdminPageSkeleton` and `MonthSectionSkeleton`. The host app imports it as `~@parole-board/common/loading`, so its lazy page's fallback doesn't pull in the rest of the library.
- **`src/testing/`**: `createFakeHost()`, `createFakeCalendarTrpc()` and `renderWithHost()`.
- **`src/fixtures/`**: all synthetic fixture data (such as `september2026`, `monthDetail()`, `calendarApiConfig` and `calendarApiError()`), plus `queryResult()`, `loadedQueryResult()`, `pendingQueryResult()`, `suspendedQuery()`, `failedQuery()` and `mutationResult()`, which stand in for React Query hooks. Import them as `~@parole-board/common/fixtures`, from tests and example files only.
- **`.examples/`**: the examples config every Parole Board library shares (below).

Components fetch data only through the hooks in this library, never with their own clients.

## Forms in dialogs

The calendar's input dialogs keep their field state in `@tanstack/react-form` and render it in `ModalForm`, a `~design-system` Modal around a real `<form>`: Enter submits, the submit button waits while `onSubmit` runs, Escape and the overlay can't close the dialog meanwhile, and a failure shows above the buttons through `editorErrorMessage`. `RadioGridField` and `CheckboxGridField` connect the tile grids to a `form.Field`. A dialog submitted by a button rather than a form uses the same parts on their own: `ModalActionRow`, `ModalError`, `modalCloseProps` and `useRestoreFocusAfterSubmit`.

## The calendar API

The hooks call Colorado's Public Calendar API, which the Modules server's `Calendar` module serves at `Calendar.usCo.paroleBoard`. The client is the Calendar module querier's branch at that path, so hooks call `admin.*` and `public.*` directly. `CalendarBranchRouter` is any state's calendar branch read off the Calendar module's router, `RouterByModule["Calendar"]` from `~@modules-server/trpc-types`, and the API types (`MonthDetail`, `MonthListPage`, `EntryDto`, `CalendarApiConfig` and the rest, in `src/api/types.ts`) are read off its procedures, since this library can't import the server library that declares them. No hook takes a calendar code: each branch serves one calendar.

| Hook                                                                                    | Procedure                     | Kind                                                                                                                                           |
| --------------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `useMonth({ year, month })`                                                             | `admin.months.get`            | Suspense read, refetched on focus and every 30 seconds (Spec D)                                                                                |
| `useMonthQueryOptions({ year, month })`                                                 | `admin.months.get`            | The same read's options, for `useQuery` where the month mustn't suspend                                                                        |
| `usePrefetchMonth(yearMonth)`                                                           | `admin.months.get`            | Prefetches a month, such as the next one, unless it was fetched in the last 30 seconds; returns a function to prefetch again on hover or focus |
| `useMonthsList({ around, search })`                                                     | `admin.months.list`           | Suspense infinite read; `fetchNextPage` and `fetchPreviousPage` send the page's cursors                                                        |
| `useAddMonthOptions()`                                                                  | `admin.months.addOptions`     | Suspense read                                                                                                                                  |
| `usePublishPreview({ monthId })`                                                        | `admin.months.publishPreview` | Suspense read                                                                                                                                  |
| `useCalendarConfig()`                                                                   | `admin.config.get`            | Suspense read, never stale                                                                                                                     |
| `useCurrentPatterns()`                                                                  | `admin.patterns.listCurrent`  | Suspense read                                                                                                                                  |
| `useCreateMonths`                                                                       | `admin.months.create`         | Mutation: creates draft months from the facility patterns                                                                                      |
| `usePublishMonth`                                                                       | `admin.months.publish`        | Mutation: publishes a DRAFT month, which locks it                                                                                              |
| `useUnpublishMonth`                                                                     | `admin.months.unpublish`      | Mutation behind "Edit month": moves a PUBLISHED month back to DRAFT, off the public site                                                       |
| `useAddEntry`, `useDeleteEntry`, `useMoveEntries`, `useCancelEntry`, `useUncancelEntry` | `admin.entries.*`             | Mutation                                                                                                                                       |

A PUBLISHED month is locked: the server answers every entry write to it with PRECONDITION_FAILED until an editor clicks Edit month. Every write except create returns the month as it is after the write, and the hook stores it as that month's query data before `mutateAsync` resolves, so nothing refetches after a success. A failure that means the editor's copy is stale (`STALE_CALENDAR_CODES`: CONFLICT, NOT_FOUND and PRECONDITION_FAILED) or an unknown one refetches only that month, and publish's CONFLICT also refetches its preview, so the screen snaps back to the server's state; BAD_REQUEST refetches nothing. Create returns no months, so it refetches the month lists, Add month's choices and the months it created. `editorErrorMessage(error, fallback)` returns the server's message when it was written for editors (CONFLICT, NOT_FOUND, PRECONDITION_FAILED and BAD_REQUEST other than input validation) and `fallback` otherwise, and `getCalendarErrorMessage(error)` falls back to a generic message; mutations and queries send every other error to the host's `reportError`. Queries never retry an error written for editors, since the answer won't change (`calendarRetry`).

The staff host's `calendarTrpc` is the `Calendar.usCo.paroleBoard` branch of `useModuleTrpcQuerier("Calendar")` from `~trpc-client-utils`, which sends the user's token and the staff app's current tenant as the `TenantId` header; the server checks that header against the state of the route it serves. Its query keys start with the `"Calendar"` prefix, and `createFakeCalendarTrpc` builds the same shape, so tests and examples use the same keys. The hooks use the `QueryClientProvider` they render under; in the staff app that is its one shared `QueryClient`, as for staff's other tRPC clients, and `calendarTrpc.queryClient` is that same client.

## Loading and errors

Components read server data with React Query's Suspense hooks (`useSuspenseQuery` through the tRPC options proxy), so a component renders only once its data is there and never branches on `isPending`. Mutations keep their own pending state, such as the waiting button, and don't suspend.

Wrap each part of a screen that loads in a `SuspenseBoundary`, with a skeleton shaped like that part as its `fallback`:

```tsx
<SuspenseBoundary fallback={<AdminPageSkeleton />} resetKeys={[month]}>
  <MonthView month={month} />
</SuspenseBoundary>
```

Give the part that loads its own boundary, so the rest of the screen stays: the month view shows `AdminPageSkeleton` only on its first load, and when the month changes its header stays while `MonthSectionSkeleton` stands in for the month below it, and only when that month isn't cached. A `SuspenseBoundary` shows the skeleton while its children suspend and an error with "Try again" if they throw. Retrying resets the failed queries, so they refetch. Pass `renderError` to show an error in the screen's own words, such as the FORBIDDEN message; it gets the caught error and the retry, and returning `undefined` keeps the default error. Build skeletons from `Skeleton`, `SkeletonText` and `SkeletonGroup`, in the loaded screen's layout and sizes; they stop pulsing when the user prefers reduced motion. Each component that suspends has a `Loading` example (inject `suspendedQuery`) and tests for its skeleton and error.

`ParoleBoardHostProvider` reports failed calendar queries: it listens to the query cache, so each failed fetch reaches `reportError` once, whether it was a first load, a background refetch or a prefetch, and however many components read it. `SuspenseBoundary` reports the other errors it catches, such as a failed lazy import, and leaves calendar API errors to the provider.

## Isolation rules

The calendar UI lives in these libraries rather than in the staff app, so it can be tested on its own and reused by each state. `eslint.config.mjs` enforces the boundaries through `@nx/enforce-module-boundaries`:

| Tag                                            | Rule                                             |
| ---------------------------------------------- | ------------------------------------------------ |
| `parole-board:common` (this library)           | Never depends on a `parole-board:state` library  |
| `parole-board:state` (`us-co`, later `us-xx`)  | Never depends on another state's library         |
| `domain:calendar` (`libs/@modules/Calendar/*`) | Never depends on a `domain:parole-board` library |

Both libraries are also tagged `scope:client`, so they can't import server libraries, and Nx rejects any library import of an app, so neither can import `apps/staff`. They may import `~@modules/Calendar/rules`, router types from `~@modules-server/trpc-types` (with `import type`), `~design-system`, `@recidiviz/design-system`, `~utils`, `~trpc-client-utils` and `~client-env-utils`.

The libraries carry no `type:*` tag, because a `type:feature` library can't import `~trpc-client-utils` or `~@modules-server/trpc-types`, which have none.

## The host

`ParoleBoardHost` is the set of services the calendar needs from the app hosting it. It is structural, so the host app builds one without these libraries importing it. In the staff app, `createParoleBoardHost` in `apps/staff/src/core/PageParole/UsCo/` maps `RootStore` onto it. `currentTenantId` is a getter, so the host follows the tenant the user switches to:

```tsx
const host: ParoleBoardHost = {
  get currentTenantId() {
    return rootStore.currentTenantId;
  },
  userStore: rootStore.userStore,
  tenantStore: rootStore.tenantStore,
  // createParoleBoardAnalytics lives in the same staff folder.
  analyticsStore: createParoleBoardAnalytics(rootStore.analyticsStore),
  calendarTrpc: {
    querier, // useModuleTrpcQuerier("Calendar").usCo.paroleBoard
    queryClient, // the staff app's singleton
  },
  reportError: (error) => captureException(error),
  // The public calendar site's https:// origin, per environment.
  publicCalendarUrl: import.meta.env.VITE_US_CO_PUBLIC_CALENDAR_URL,
};

<UsCoParoleCalendarAdmin host={host} />;
```

The staff app builds the host in the admin tool's lazily loaded chunk, so the client and the rest of these libraries stay out of its main bundle. There, `UsCoParoleCalendarAdminWithHost` gets the querier from `useModuleTrpcQuerier` in a component and passes it to `createParoleBoardHost`. Without `VITE_MODULE_BACKEND_URL` it shows the offline or not-configured message and never builds the querier. `ParoleBoardAnalytics` declares one method per admin calendar event; the staff adapter `createParoleBoardAnalytics` sends each to `AnalyticsStore.track` under its `frontend.pb_public_calendar_*` name. Event metadata holds months, counts, kind codes and public location codes only, never emails, ids or free text, because it goes to Segment.

## Tests, lint and examples

```bash
nx test @parole-board/common
nx lint @parole-board/common --fix
nx typecheck @parole-board/common
```

Render components in tests with `renderWithHost(ui, { host, route })`, which provides the host's `calendarTrpc.queryClient`. To check an analytics call, build a host with `createFakeHost()` and spy on its methods with `vi.spyOn`. The fake host's calendar client fails every request; to test a hook against answers, pass `createFakeHost({ calendarTrpc: createFakeCalendarTrpc({ procedures }) })`, where `procedures` maps a path such as `"admin.months.get"` to a function of the input.

## Examples

Every Parole Board library renders its `*.examples.tsx` files with its own targets, sharing the config in `.examples/`:

```bash
nx examples @parole-board/common [path]        # paths are relative to the library, default src
nx build-examples @parole-board/common [path]  # static build in examples-static/
```

Both targets run Storybook from the library's folder with `--config-dir ../common/.examples`, and `examples` adds `--no-open`, so it doesn't open a browser on every run; open the URL it prints in the terminal. Copy both targets as they are. `main.ts` scans whichever library it runs from, so a library adds the two targets and no config. Story ids are the library's folder name plus the file's path: `us-co/src/AdminRootContent.examples.tsx` → `OfflineOrDemo` is `us-co-src-adminrootcontent--offline-or-demo`. The ui-examples skill has the URL recipe and server discovery.

`preview.ts` wraps each story in a `MemoryRouter` (at `parameters.route` when set), a `ParoleBoardHostProvider` with `createFakeHost()` and a `QueryClientProvider` with the fake host's new `QueryClient`, which has retries off, and loads the `~design-system` global styles and the staff fonts, with nothing from `apps/staff`.

A container that calls a data hook swaps it for fixture data with `react-magnetic-di`. Wrap the component with `withDi` and render the result from the story; files that share injectables keep them in an array and spread it:

```tsx
const defaults = [useConfigDi];
const DraftView = withDi(ParoleCalendarAdminView, [...defaults, useMonthDi]);
const LoadingView = withDi(ParoleCalendarAdminView, [
  ...defaults,
  useMonthSuspendedDi,
]);

export default {};
export const Draft = () => <DraftView />;
export const Loading = () => <LoadingView />;
```

For the same hook, the later entry wins, so a story can override a shared default by listing its own after the spread. Render the `withDi` component inside an arrow function rather than exporting it directly, because Storybook reads the forwardRef object `withDi` returns as a story object and fails to render it. Its Babel plugin runs only in this examples build, never in the library builds, Vitest or the staff build, and lint rejects importing `react-magnetic-di` outside example files and `~@parole-board/common/fixtures` outside tests and example files. The plugin only wraps imported values, so inject the hook a component imports. It skips `libs/@modules`, because it also wraps type-only imports used as generic arguments, which then fail to import in the browser. `us-co/src/ParoleCalendarAdminView.examples.tsx` injects `useMonth`, the paged `useMonthsList` (with `infiniteQueryResult`) and a fixed clock.

## How a state adds a Parole Board library

1. Create `libs/@parole-board/us-xx` with the tags `scope:client`, `domain:parole-board` and `parole-board:state`, and add its `~@parole-board/us-xx` alias to `tsconfig.base.json`.
2. Export `<UsXxParoleCalendarAdmin host />`, built on this library's hooks, `CalendarGrid` and test helpers. Put anything another state could use in this library instead.
3. Add the state's `calendarConfig` and route permission (Spec D, "How a state adds a calendar").
4. Mount it from the staff app the way US_CO does: a view in `apps/staff/src/core/PageParole/Us<Xx>/`, registered in `PUBLIC_CALENDAR_COMPONENTS_BY_TENANT`.
5. Copy the `examples` and `build-examples` targets from `us-co/project.json`. They point at this library's shared `.examples/` config and pass `--no-open`, so nothing else is needed.
