# @typesense/client

Shared FE-facing Typesense module: the client factory, collection schemas, FE
scope-to-filter compilation, and read-only inspect tooling. Imported by the
staff frontend and `staff-server`.

Companion lib: [`@typesense/tools`](../tools/) owns write operations
(provision, migrate-schemas), the local Docker cluster, and the Firestore-emulator
sync watcher.

```ts
import {
  createTypesenseClient,
  schemas,
  resolveCaseloadScope,
  toCaseloadTypesenseFilter,
} from "~@typesense/client";
```

## What's here

- [`src/client.ts`](src/client.ts) — `createTypesenseClient` factory plus a
  localhost-defaulting variant for offline use.
- [`src/schemas/index.ts`](src/schemas/index.ts) — canonical Typesense
  collection schemas. Single source of truth for all consumers: backfill-fn,
  sync-fn, provision, migrate-schemas and the search bar.
- [`src/scope/`](src/scope/) — FE caseload-visibility scope resolution and
  compilation to Typesense `filter_by` clauses.
- [`src/export-collections.ts`](src/export-collections.ts) — emits
  collection→fields JSON to stdout for consumption by the atmos stack files
  (`!exec` tag).
- [`src/inspect.ts`](src/inspect.ts) — read-only introspection of a remote
  cluster, via `TYPESENSE_API_INSPECT_KEY`.

  **That key is not yet least-privilege.** A dedicated `collections:list,get`
  ops key has still to be minted. Until it is, confirm what the current value
  actually carries before assuming it is read-only — `GET /keys` lists each
  key's actions and `value_prefix` without exposing any value. The same value is
  deployed to `staff-server`, which reads it for the Profile admin panel, so its
  scope is the panel's blast radius.

## Remote cluster introspection

All read-only — safe to run against either environment.

```bash
nx collection-list '@typesense/client' -c staging
# Plain list of collection names, one per line. Pipe-friendly.

nx collection-summary '@typesense/client' -c staging
# Names + document counts + field counts (console.table format).

nx collection-schema '@typesense/client' -c staging --collection=supervisionStaff
# Full collection schema (fields, settings, doc count) as pretty JSON.
```

Swap `staging` ↔ `production` on `-c` to switch clusters.

Inspect reads `TYPESENSE_HOST` and `TYPESENSE_API_INSPECT_KEY` from the
SOPS-encrypted env file for the chosen configuration. The full key inventory
lives in [`env.staging.enc.yaml`](env.staging.enc.yaml) / [`env.production.enc.yaml`](env.production.enc.yaml).

## Rotating the Typesense API keys

`nx rotate-keys '@typesense/tools'` rotates four keys for one cluster:

| `--key`    | Key                         | Used by                                 |
| ---------- | --------------------------- | --------------------------------------- |
| `search`   | `TYPESENSE_API_SEARCH_KEY`  | staff-server, to sign scoped keys       |
| `inspect`  | `TYPESENSE_API_INSPECT_KEY` | staff-server admin panel, inspect tools |
| `write`    | `TYPESENSE_API_WRITE_KEY`   | provision and migrate-schemas           |
| `function` | `typesense-write-api-key`   | typesense-sync and typesense-backfill   |

The write and function keys have the same scope, but they stay separate keys.
Engineers hold the write key, so if you revoke it, indexing continues.

The script mints each new key with the old key's scope, verifies it against the
cluster, and writes it into every SOPS file that points at that cluster. It
never prints a key value. It needs access to the cluster's admin key.

```bash
nx rotate-keys '@typesense/tools' -c staging                      # all four keys
nx rotate-keys '@typesense/tools' -c staging -- --key=search      # one key
```

A normal rotation leaves the old keys live, because each consumer keeps using
them until it gets the new value. Finish it in this order, and skip the steps
for keys that you did not rotate. The script prints the steps that apply.

1. Commit the SOPS files that the script changed.
2. For the search and inspect keys, redeploy staff-server for that environment,
   and confirm that search works.
3. For the function key, apply the `apps/typesense-api-key` stack entry, which
   adds a new Secret Manager version. Then restart typesense-sync and
   typesense-backfill, because each instance reads the `latest` version only
   when it starts.
4. Revoke the old keys with the ids that the script printed:

   ```bash
   nx rotate-keys '@typesense/tools' -c staging -- --revoke=<ids>
   ```

   Until you revoke the old search key, scoped keys signed with it stay valid
   until their `expires_at`.

   If you lost the ids, run `--list`. It shows each key on the cluster, and
   marks a key that no file in `CANDIDATE_FILES` holds as "not in a tracked
   SOPS file". That label does not mean the key is unused. The cluster can also
   hold keys that the script does not manage, such as keys made by hand, so
   confirm who uses a key before you revoke it.

If a key is compromised, add `--revoke-old` to revoke the old keys in the same
run. Each consumer of an old key then fails until it gets the new key.

The script does not rotate the cluster admin key.

### The search key must stay search-only

The minting endpoint signs runtime scoped keys with the search key, and
Typesense enforces a scoped key's filter only when its parent is
`documents:search`-only. The script always mints the search key with exactly
that action on `BROWSER_SEARCHABLE_COLLECTIONS` in
[`src/schemas/index.ts`](src/schemas/index.ts), and it fails if the new key can
list collections.

**Keys are immutable.** When you add a collection to
`BROWSER_SEARCHABLE_COLLECTIONS`, run `--key=search` to re-mint the key. A key
minted before a collection existed cannot search it, and the browser gets a 403
that names no collection.

### Every copy must change together

Each key lives in several SOPS files. The script reads only the files listed
for the selected cluster in `CANDIDATE_FILES` in
[`rotate-keys.ts`](../tools/src/rotate-keys.ts), and updates each one whose
`TYPESENSE_HOST` matches that cluster. The secrets file has no
`TYPESENSE_HOST`, so the script relies on its file name instead.

| Reads it                           | File                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| local `nx dev staff`               | `libs/@typesense/client/env.staging.enc.yaml`                                                    |
| ops tooling and inspect commands   | `libs/@typesense/client/env.{staging,production}.enc.yaml`                                       |
| provision and migrate-schemas      | `libs/@typesense/tools/env.{staging,production}.enc.yaml`                                        |
| deployed staging                   | `apps/staff-server/gae-staging.enc.yaml`                                                         |
| deployed staging-demo              | `apps/staff-server/gae-staging-demo.enc.yaml`                                                    |
| deployed production                | `apps/staff-server/gae-production.enc.yaml`                                                      |
| typesense-sync, typesense-backfill | `libs/atmos/components/terraform/secrets/sops/recidiviz-dashboard-{staging,production}.enc.yaml` |

When a new file starts to hold one of these keys, add it to `CANDIDATE_FILES`.
A copy that the script misses does not fail at deploy. It fails for users after
the old key is revoked, with `Forbidden - a valid x-typesense-api-key header
must be sent`, a message that names neither the key nor the file.
TODO(OBT-55038) replaces the copies with one value injected at deploy time.

## Health check from a workstation

```bash
curl https://typesense-staging.recidiviz.org/health    # public, no auth needed
```

For full cluster health, alert triage, and deployment runbooks see [`libs/atmos/components/terraform/apps/typesense/RUNBOOK.md`](../../atmos/components/terraform/apps/typesense/RUNBOOK.md).

## Running unit tests

Run `nx test '@typesense/client'` to execute the unit tests via [Vitest](https://vitest.dev/).
