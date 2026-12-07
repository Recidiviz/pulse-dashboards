// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import { Errors } from "typesense";

import { runBackfill } from "../src/backfill";

// ---------------------------------------------------------------------------
// Integration harness for runBackfill: fake Firestore + Typesense clients wired
// in via module mocks, so the real backfill + prune flow (paging, projection,
// import, export-diff, delete) can be driven without a live cluster or emulator.
// ---------------------------------------------------------------------------

type FakeDoc = {
  id: string;
  data: Record<string, unknown>;
};

// Merge sources are addressed by document PATH, not id — that's what carries
// the parent record id for a subcollection doc.
type FakePathDoc = {
  path: string;
  data: Record<string, unknown>;
};

type FakeSnapshot = {
  empty: boolean;
  size: number;
  docs: Array<{
    id: string;
    data: () => Record<string, unknown>;
    ref: { path: string };
  }>;
};

type FakeQuery = {
  where: (field: string, op: string, value: unknown) => FakeQuery;
  orderBy: (field?: unknown) => FakeQuery;
  limit: (n: number) => FakeQuery;
  startAfter: (cursor: { id: string }) => FakeQuery;
  select: (...fields: string[]) => FakeQuery;
  get: () => Promise<FakeSnapshot>;
};

type FakeFirestore = {
  collection: (name: string) => FakeQuery;
  collectionGroup: (name: string) => FakeQuery;
};

type FakeTypesenseClient = {
  collections: (name: string) => {
    documents: (id?: string) => {
      import: (docs: unknown[], opts?: unknown) => Promise<unknown>;
      export: (options?: {
        include_fields?: string;
        filter_by?: string;
      }) => Promise<string>;
      delete: () => Promise<unknown>;
    };
  };
};

// Holders the module mocks read from, so each test installs its own fakes.
const { firestoreHolder, typesenseHolder } = vi.hoisted(() => ({
  firestoreHolder: { current: undefined as FakeFirestore | undefined },
  typesenseHolder: { current: undefined as FakeTypesenseClient | undefined },
}));

vi.mock("firebase-admin", () => {
  const firestore = (() => firestoreHolder.current) as unknown as {
    (): FakeFirestore | undefined;
    FieldPath: { documentId: () => string };
  };
  // backfillCollection orders by documentId(); the fake query ignores the arg.
  firestore.FieldPath = { documentId: () => "__name__" };
  return { firestore };
});

// Only the client factory is faked. The doc-id helpers in the same module pass
// through to the real implementations on purpose: these tests assert on composed
// ids, so stubbing them would make those assertions meaningless.
vi.mock("~@typesense/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~@typesense/client")>()),
  createTypesenseClientFromEnv: () => typesenseHolder.current,
}));

// Serves a fixed set of docs per collection, honoring the stateCode equality
// filter and the id-ordered pagination (orderBy(documentId) + startAfter) that
// backfillCollection relies on.
// `groups` registers docs reachable via collectionGroup(), keyed by group name,
// each carrying its full Firestore path so mergeDocIdFromPath has something to
// parse.
// `hooks.onSelect` fires on every select() call, and a test can throw from it
// to exercise the confirming-scan failure path. A merge source selects too, so
// a test using it to probe "did the confirming scan run" declares no merge
// sources.
function makeFirestore(
  collections: Record<string, FakeDoc[]>,
  groups: Record<string, FakePathDoc[]> = {},
  hooks: { onSelect?: (fields: string[]) => void } = {},
): FakeFirestore {
  function query(
    name: string,
    opts: {
      state?: string[];
      afterId?: string;
      limit?: number;
      // Field mask from select(). `undefined` = no select() called (full data);
      // `[]` = a bare select() (document refs only, empty data).
      select?: string[];
    },
  ): FakeQuery {
    return {
      where: (field, _op, value) =>
        query(name, {
          ...opts,
          state:
            field === "stateCode"
              ? (Array.isArray(value) ? value : [value]).map(String)
              : opts.state,
        }),
      orderBy: () => query(name, opts),
      limit: (n) => query(name, { ...opts, limit: n }),
      startAfter: (cursor) => query(name, { ...opts, afterId: cursor.id }),
      // Mirrors Firestore's field mask, including the case that matters for the
      // prune's confirming scan: a bare select() yields docs whose data() is
      // EMPTY. Masking faithfully is what makes the field-composed-id test real
      // — a fake that ignored the mask would pass even if scanSourceIds forgot
      // to select the id fields.
      select: (...fields) => {
        hooks.onSelect?.(fields);
        return query(name, { ...opts, select: fields });
      },
      get: async () => {
        let docs = [...(collections[name] ?? [])];
        if (opts.state !== undefined) {
          docs = docs.filter((d) =>
            opts.state?.includes(String(d.data["stateCode"])),
          );
        }
        docs.sort((a, b) => a.id.localeCompare(b.id));
        if (opts.afterId !== undefined) {
          const idx = docs.findIndex((d) => d.id === opts.afterId);
          if (idx >= 0) docs = docs.slice(idx + 1);
        }
        const page =
          opts.limit !== undefined ? docs.slice(0, opts.limit) : docs;
        const mask = opts.select;
        const project = (data: Record<string, unknown>) => {
          if (mask === undefined) return data;
          const out: Record<string, unknown> = {};
          for (const f of mask) if (f in data) out[f] = data[f];
          return out;
        };
        return {
          empty: page.length === 0,
          size: page.length,
          docs: page.map((d) => ({
            id: d.id,
            data: () => project(d.data),
            ref: { path: `${name}/${d.id}` },
          })),
        };
      },
    };
  }

  // Collection groups honour the same where/paging/select contract as a root
  // collection, because backfillCollection now scans them the same way — it
  // pages with orderBy(documentId()) + startAfter, which for a group orders by
  // full PATH. A fake that returned everything regardless would never exercise
  // that, and would loop forever on a group larger than one page.
  //
  // Honouring the stateCode filter is what makes the read-scope assertions
  // real: a fake that ignored it would pass even with `hasStateCode` dropped.
  function groupQuery(
    name: string,
    opts: {
      // Every value an `in` query accepts, not just one.
      state?: string[];
      afterPath?: string;
      limit?: number;
      select?: string[];
    } = {},
  ): FakeQuery {
    return {
      where: (field, _op, value) =>
        groupQuery(name, {
          ...opts,
          state:
            field === "stateCode"
              ? (Array.isArray(value) ? value : [value]).map(String)
              : opts.state,
        }),
      orderBy: () => groupQuery(name, opts),
      limit: (n) => groupQuery(name, { ...opts, limit: n }),
      startAfter: (cursor) =>
        groupQuery(name, {
          ...opts,
          afterPath: (cursor as unknown as { ref: { path: string } }).ref.path,
        }),
      select: (...fields) => {
        hooks.onSelect?.(fields);
        return groupQuery(name, { ...opts, select: fields });
      },
      get: async () => {
        let docs = [...(groups[name] ?? [])];
        if (opts.state !== undefined) {
          docs = docs.filter((d) =>
            opts.state?.includes(String(d.data["stateCode"])),
          );
        }
        docs.sort((a, b) => a.path.localeCompare(b.path));
        if (opts.afterPath !== undefined) {
          const idx = docs.findIndex((d) => d.path === opts.afterPath);
          if (idx >= 0) docs = docs.slice(idx + 1);
        }
        const page =
          opts.limit !== undefined ? docs.slice(0, opts.limit) : docs;
        const mask = opts.select;
        const project = (data: Record<string, unknown>) => {
          if (mask === undefined) return data;
          const out: Record<string, unknown> = {};
          for (const f of mask) if (f in data) out[f] = data[f];
          return out;
        };
        return {
          empty: page.length === 0,
          size: page.length,
          docs: page.map((d) => ({
            id: d.path.split("/").pop() ?? "",
            data: () => project(d.data),
            ref: { path: d.path },
          })),
        };
      },
    };
  }

  return {
    collection: (name) => query(name, {}),
    collectionGroup: (name) => groupQuery(name),
  };
}

// `id` is required; any other keys are
// arbitrary so callers can pin constantFields discriminators (stateCode,
// opportunityType, …) that the filter_by parser matches on.
type TypesenseDoc = Record<string, unknown> & { id: string };

// Records imports/exports/deletes for assertions. export() honors filter_by
// as either a single `key:=value` clause or several joined by ` && `, matching
// how buildPruneFilter emits them — so the fake mirrors the cluster's scoping.
// `hooks.onExport` fires at the start of export(), which is the moment BETWEEN
// the import scan and the prune's confirming scan. That makes it the seam for
// simulating an ETL write landing mid-backfill: the hook pushes the new doc into
// both fakes, so the export returns it (as the realtime sync extension would)
// and the confirming scan then finds it in Firestore.
// hooks.rejectDoc returns a rejection message for a document, or undefined to
// accept it. Like typesense-js, the fake throws an ImportError carrying every
// result line when any document is rejected, and still keeps the accepted
// documents. hooks.importError makes the import throw with no result lines.
function makeTypesense(
  existing: Record<string, TypesenseDoc[]>,
  hooks: {
    onExport?: () => void;
    rejectDoc?: (doc: Record<string, unknown>) => string | undefined;
    importError?: Error;
  } = {},
) {
  const importedDocs: Record<string, Array<Record<string, unknown>>> = {};
  const deletedIds: Record<string, string[]> = {};
  const exportOptions: Array<{ name: string; filter_by?: string }> = [];

  const client: FakeTypesenseClient = {
    collections: (name) => ({
      documents: (id?: string) => ({
        import: async (docs) => {
          if (hooks.importError) throw hooks.importError;
          const results = (docs as Array<Record<string, unknown>>).map(
            (doc) => {
              const error = hooks.rejectDoc?.(doc);
              if (error !== undefined) return { success: false, error };
              (importedDocs[name] ??= []).push(doc);
              return { success: true };
            },
          );
          if (results.some((result) => !result.success)) {
            throw new Errors.ImportError("documents failed", results);
          }
          return results;
        },
        export: async (options) => {
          exportOptions.push({ name, filter_by: options?.filter_by });
          hooks.onExport?.();
          let docs = existing[name] ?? [];
          if (options?.filter_by) {
            const clauses = options.filter_by
              .split(/\s*&&\s*/)
              .map((c) => c.match(/^(\w+):=(.+)$/))
              .filter((m): m is RegExpMatchArray => m !== null);
            for (const [, key, value] of clauses) {
              docs = docs.filter((d) => d[key] === value);
            }
          }
          return docs.map((d) => JSON.stringify({ id: d.id })).join("\n");
        },
        delete: async () => {
          (deletedIds[name] ??= []).push(id as string);
          return {};
        },
      }),
    }),
  };

  return { client, importedDocs, deletedIds, exportOptions };
}

describe("runBackfill — state-scoped backfill + prune", () => {
  const ENV_KEYS = [
    "BACKFILL_IMPORT_RATE_PER_SEC",
    "BACKFILL_PRUNE_STALE",
    "BACKFILL_BATCH_SIZE",
    "BACKFILL_CONCURRENCY",
  ];
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
    // Disable the rate limiter so imports/deletes don't incur real setTimeout
    // spacing — keeps these tests fast and deterministic.
    process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = "0";
    delete process.env["BACKFILL_PRUNE_STALE"]; // default: prune on
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  it("imports only the scoped state's docs and prunes only that state's stale docs", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID" } },
        { id: "b", data: { stateCode: "US_ID" } },
        { id: "c", data: { stateCode: "US_ND" } },
      ],
    });
    const ts = makeTypesense({
      clients: [
        { id: "a", stateCode: "US_ID" },
        { id: "stale", stateCode: "US_ID" }, // US_ID, absent from Firestore → prune
        { id: "c", stateCode: "US_ND" },
        { id: "d", stateCode: "US_ND" }, // other state → must survive
      ],
    });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    // Scan was scoped: only US_ID docs imported, the US_ND doc `c` never read.
    expect(ts.importedDocs["clients"]?.map((d) => d["id"]).sort()).toEqual([
      "a",
      "b",
    ]);
    // Export was filtered to the same state.
    expect(ts.exportOptions).toEqual([
      { name: "clients", filter_by: "stateCode:=US_ID" },
    ]);
    // Only the US_ID straggler deleted; US_ND docs untouched.
    expect(ts.deletedIds["clients"]).toEqual(["stale"]);
    expect(summary.collections[0]).toMatchObject({
      name: "clients",
      imported: 2,
      deleted: 1,
    });
    expect(summary.totals).toEqual({
      scanned: 2,
      imported: 2,
      failed: 0,
      deleted: 1,
    });
  });

  it("refuses to prune when the scoped Firestore scan is empty (safety valve)", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "c", data: { stateCode: "US_ND" } }], // no US_ID docs
    });
    const ts = makeTypesense({
      clients: [{ id: "x", stateCode: "US_ID" }], // US_ID docs DO exist in Typesense
    });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    // Nothing imported, and the safety valve returns before export/delete so a
    // 0-doc scan can't wipe the state's live index.
    expect(ts.importedDocs["clients"]).toBeUndefined();
    expect(ts.exportOptions).toEqual([]);
    expect(ts.deletedIds["clients"]).toBeUndefined();
    expect(summary.totals).toEqual({
      scanned: 0,
      imported: 0,
      failed: 0,
      deleted: 0,
    });
  });

  it("skips the prune entirely when BACKFILL_PRUNE_STALE=false", async () => {
    process.env["BACKFILL_PRUNE_STALE"] = "false";
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "a", data: { stateCode: "US_ID" } }],
    });
    const ts = makeTypesense({
      clients: [
        { id: "a", stateCode: "US_ID" },
        { id: "stale", stateCode: "US_ID" },
      ],
    });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    expect(ts.importedDocs["clients"]?.map((d) => d["id"])).toEqual(["a"]);
    expect(ts.exportOptions).toEqual([]); // no export
    expect(ts.deletedIds["clients"]).toBeUndefined(); // no deletes
    expect(summary.totals).toEqual({
      scanned: 1,
      imported: 1,
      failed: 0,
      deleted: 0,
    });
  });

  it("without a state scope, exports unfiltered and prunes across all states", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "a", data: { stateCode: "US_ID" } }],
    });
    const ts = makeTypesense({
      clients: [
        { id: "a", stateCode: "US_ID" },
        { id: "b", stateCode: "US_ND" }, // stale relative to the whole collection
      ],
    });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode"] },
    ]);

    expect(ts.exportOptions).toEqual([
      { name: "clients", filter_by: undefined },
    ]);
    expect(ts.deletedIds["clients"]).toEqual(["b"]);
    expect(summary.totals.deleted).toBe(1);
  });

  it("paginates the scoped scan and accumulates ids across pages before pruning", async () => {
    process.env["BACKFILL_BATCH_SIZE"] = "2";
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID" } },
        { id: "b", data: { stateCode: "US_ID" } },
        { id: "c", data: { stateCode: "US_ID" } },
        { id: "z", data: { stateCode: "US_ND" } },
      ],
    });
    const ts = makeTypesense({
      clients: [
        { id: "a", stateCode: "US_ID" },
        { id: "b", stateCode: "US_ID" },
        { id: "c", stateCode: "US_ID" },
        { id: "old", stateCode: "US_ID" }, // stale across the paged scan
      ],
    });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    // 3 US_ID docs over 2 pages (2 + 1); the prune sees the full set, so only
    // `old` is stale and `z` (US_ND) is never a candidate.
    expect(ts.importedDocs["clients"]?.map((d) => d["id"]).sort()).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(ts.deletedIds["clients"]).toEqual(["old"]);
    expect(summary.collections[0]).toMatchObject({
      pages: 2,
      imported: 3,
      deleted: 1,
    });
  });
});

// The import scan builds `firestoreIds` over minutes on a large collection, and
// the realtime sync extension indexes Firestore writes as they land. So a doc the
// ETL writes behind the scan cursor is in the Typesense export but not in the
// snapshot — it looks stale while being live. The prune re-scans Firestore after
// the export and keeps only candidates still absent.
describe("runBackfill — confirming prune candidates against Firestore", () => {
  const ENV_KEYS = ["BACKFILL_IMPORT_RATE_PER_SEC", "BACKFILL_PRUNE_STALE"];
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
    process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = "0";
    delete process.env["BACKFILL_PRUNE_STALE"];
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  it("spares a doc written mid-scan but deletes one that is genuinely gone", async () => {
    // `a` was scanned. `gone` is in Typesense only — genuinely stale. `late`
    // arrives during the run, after the scan has already passed its page.
    const fsClients: FakeDoc[] = [{ id: "a", data: { stateCode: "US_ID" } }];
    const tsClients: TypesenseDoc[] = [
      { id: "a", stateCode: "US_ID" },
      { id: "gone", stateCode: "US_ID" },
    ];

    firestoreHolder.current = makeFirestore({ clients: fsClients });
    const ts = makeTypesense(
      { clients: tsClients },
      {
        onExport: () => {
          // The ETL writes `late`; the realtime extension indexes it at once. So
          // it is visible to this export AND to the confirming scan that follows.
          fsClients.push({ id: "late", data: { stateCode: "US_ID" } });
          tsClients.push({ id: "late", stateCode: "US_ID" });
        },
      },
    );
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    // Both `gone` and `late` were candidates; only `gone` survives confirmation.
    expect(ts.deletedIds["clients"]).toEqual(["gone"]);
    expect(summary.collections[0]).toMatchObject({ imported: 1, deleted: 1 });
  });

  it("does not confirm-scan at all when nothing looks stale", async () => {
    const selectCalls: string[][] = [];
    firestoreHolder.current = makeFirestore(
      { clients: [{ id: "a", data: { stateCode: "US_ID" } }] },
      {},
      { onSelect: (fields) => selectCalls.push(fields) },
    );
    const ts = makeTypesense({ clients: [{ id: "a", stateCode: "US_ID" }] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    // The common path must pay nothing for this guard.
    expect(selectCalls).toEqual([]);
    expect(ts.deletedIds["clients"]).toBeUndefined();
    expect(summary.totals.deleted).toBe(0);
  });

  it("selects the id fields when the doc id is field-composed", async () => {
    // The `opportunities` shape: the id comes from document FIELDS, so the
    // confirming scan must project those fields. A bare select() would blank the
    // data, collapse every composed id to the Firestore doc id, confirm nothing,
    // and delete the live doc below.
    const selectCalls: string[][] = [];
    const fsOpps: FakeDoc[] = [
      {
        id: "1",
        data: {
          stateCode: "US_TN",
          externalId: "123",
          opportunityType: "usTnLSU",
        },
      },
    ];
    const tsOpps: TypesenseDoc[] = [
      { id: "us_tn_123_usTnLSU", stateCode: "US_TN" },
    ];

    firestoreHolder.current = makeFirestore(
      { opportunities: fsOpps },
      {},
      {
        onSelect: (fields) => selectCalls.push(fields),
      },
    );
    const ts = makeTypesense(
      { opportunities: tsOpps },
      {
        onExport: () => {
          fsOpps.push({
            id: "2",
            data: {
              stateCode: "US_TN",
              externalId: "456",
              opportunityType: "usTnLSU",
            },
          });
          tsOpps.push({ id: "us_tn_456_usTnLSU", stateCode: "US_TN" });
        },
      },
    );
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [
        {
          name: "opportunities",
          fields: ["stateCode", "externalId", "opportunityType"],
          docIdOverrides: {
            type: "fields",
            fields: ["stateCode", "externalId", "opportunityType"],
            lowercaseFields: ["stateCode"],
          },
        },
      ],
      "US_TN",
    );

    expect(selectCalls).toEqual([
      ["stateCode", "externalId", "opportunityType"],
    ]);
    // The mid-run opportunity survives, which only works if the mask above let
    // the confirming scan recompose its id.
    expect(ts.deletedIds["opportunities"]).toBeUndefined();
    expect(summary.totals.deleted).toBe(0);
  });

  it("deletes nothing when the confirming scan fails", async () => {
    firestoreHolder.current = makeFirestore(
      { clients: [{ id: "a", data: { stateCode: "US_ID" } }] },
      {},
      {
        onSelect: () => {
          throw new Error("firestore unavailable");
        },
      },
    );
    const ts = makeTypesense({
      clients: [
        { id: "a", stateCode: "US_ID" },
        { id: "stale", stateCode: "US_ID" },
      ],
    });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "clients", fields: ["stateCode"] }],
      "US_ID",
    );

    // `stale` really is stale, but unconfirmed is unconfirmed — skip, don't
    // guess. The next run reconciles.
    expect(ts.deletedIds["clients"]).toBeUndefined();
    expect(summary.collections[0]).toMatchObject({ imported: 1, deleted: 0 });
  });
});

describe("runBackfill — multi-source targets (constantFields + docIdOverrides)", () => {
  const savedRate = process.env["BACKFILL_IMPORT_RATE_PER_SEC"];

  beforeEach(() => {
    process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = "0";
    delete process.env["BACKFILL_PRUNE_STALE"];
  });

  afterEach(() => {
    if (savedRate === undefined)
      delete process.env["BACKFILL_IMPORT_RATE_PER_SEC"];
    else process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = savedRate;
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  it("reads from sourceCollection, stamps constantFields, and prefixes docIds", async () => {
    firestoreHolder.current = makeFirestore({
      // The unified Typesense target is `opportunities`, but the Firestore
      // source is per-state, per-opp. Same-person collision: both `US_TN_CR`
      // and `US_TN_LSU` key their record for person ABC as `US_TN_ABC`.
      US_TN_compliantReporting: [
        { id: "US_TN_ABC", data: { externalId: "ABC" } },
      ],
      US_TN_LSU: [{ id: "US_TN_ABC", data: { externalId: "ABC" } }],
    });
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill([
      {
        name: "opportunities",
        sourceCollection: "US_TN_compliantReporting",
        fields: ["externalId"],
        constantFields: {
          stateCode: "US_TN",
          opportunityType: "compliantReporting",
        },
        docIdOverrides: { type: "prefix", prefix: "compliantReporting" },
      },
      {
        name: "opportunities",
        sourceCollection: "US_TN_LSU",
        fields: ["externalId"],
        constantFields: { stateCode: "US_TN", opportunityType: "LSU" },
        docIdOverrides: { type: "prefix", prefix: "LSU" },
      },
    ]);

    // Both source docs land in `opportunities` with prefixed ids — no collision.
    const imported = ts.importedDocs["opportunities"] ?? [];
    expect(imported.map((d) => d["id"]).sort()).toEqual([
      "LSU_US_TN_ABC",
      "compliantReporting_US_TN_ABC",
    ]);
    // constantFields stamped on every emitted doc.
    expect(imported.every((d) => d["stateCode"] === "US_TN")).toBe(true);
    expect(imported.map((d) => d["opportunityType"]).sort()).toEqual([
      "LSU",
      "compliantReporting",
    ]);
    expect(summary.totals).toEqual({
      scanned: 2,
      imported: 2,
      failed: 0,
      deleted: 0,
    });
  });

  it("prunes only within its own (stateCode, opportunityType) partition", async () => {
    firestoreHolder.current = makeFirestore({
      US_TN_compliantReporting: [{ id: "keep", data: { externalId: "K" } }],
    });
    const ts = makeTypesense({
      opportunities: [
        // Prefixed CR doc matching Firestore → survives.
        {
          id: "compliantReporting_keep",
          stateCode: "US_TN",
          opportunityType: "compliantReporting",
        },
        // Prefixed CR doc absent from Firestore → THIS partition's stragler.
        {
          id: "compliantReporting_stale",
          stateCode: "US_TN",
          opportunityType: "compliantReporting",
        },
        // Different opp type in the same state → must NOT be deleted by CR run.
        {
          id: "LSU_alive",
          stateCode: "US_TN",
          opportunityType: "LSU",
        },
        // Different state, same opp type → must NOT be deleted either.
        {
          id: "compliantReporting_othertate",
          stateCode: "US_ID",
          opportunityType: "compliantReporting",
        },
      ],
    });
    typesenseHolder.current = ts.client;

    await runBackfill([
      {
        name: "opportunities",
        sourceCollection: "US_TN_compliantReporting",
        fields: ["externalId"],
        constantFields: {
          stateCode: "US_TN",
          opportunityType: "compliantReporting",
        },
        docIdOverrides: { type: "prefix", prefix: "compliantReporting" },
      },
    ]);

    // Export scoped to this source's partition only.
    expect(ts.exportOptions).toEqual([
      {
        name: "opportunities",
        filter_by: "stateCode:=US_TN && opportunityType:=compliantReporting",
      },
    ]);
    // Only the in-partition stragler deleted.
    expect(ts.deletedIds["opportunities"]).toEqual([
      "compliantReporting_stale",
    ]);
  });

  it("skips sources whose constantFields.stateCode doesn't match the invocation stateCode", async () => {
    firestoreHolder.current = makeFirestore({
      US_TN_compliantReporting: [
        { id: "US_TN_ABC", data: { stateCode: "US_TN" } },
      ],
      US_ID_compliantReporting: [
        { id: "US_ID_XYZ", data: { stateCode: "US_ID" } },
      ],
    });
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [
        {
          name: "opportunities",
          sourceCollection: "US_TN_compliantReporting",
          fields: [],
          constantFields: {
            stateCode: "US_TN",
            opportunityType: "compliantReporting",
          },
          docIdOverrides: { type: "prefix", prefix: "compliantReporting" },
        },
        {
          name: "opportunities",
          sourceCollection: "US_ID_compliantReporting",
          fields: [],
          constantFields: {
            stateCode: "US_ID",
            opportunityType: "compliantReporting",
          },
          docIdOverrides: { type: "prefix", prefix: "compliantReporting" },
        },
      ],
      "US_TN",
    );

    // Only the US_TN source ran; US_ID source was skipped entirely (no
    // import, no export, no delete).
    const imported = ts.importedDocs["opportunities"] ?? [];
    expect(imported.map((d) => d["id"])).toEqual([
      "compliantReporting_US_TN_ABC",
    ]);
    expect(ts.exportOptions).toEqual([
      {
        name: "opportunities",
        filter_by: "stateCode:=US_TN && opportunityType:=compliantReporting",
      },
    ]);
  });

  it("filters an opportunity source scan by stateCode even when constantFields pins the state", async () => {
    // The ETL validates `stateCode` on every opportunity document it writes, so
    // the scan is always state-filtered — including for sources whose
    // constantFields already pin the state. A document missing `stateCode` is
    // silently excluded, which is only safe because of that ETL guarantee.
    firestoreHolder.current = makeFirestore({
      US_TN_compliantReporting: [
        { id: "US_TN_ABC", data: { externalId: "ABC", stateCode: "US_TN" } },
        { id: "US_ID_XYZ", data: { externalId: "XYZ", stateCode: "US_ID" } },
        { id: "US_TN_NOSC", data: { externalId: "NOSC" } },
      ],
    });
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [
        {
          name: "opportunities",
          sourceCollection: "US_TN_compliantReporting",
          fields: ["externalId"],
          constantFields: {
            stateCode: "US_TN",
            opportunityType: "compliantReporting",
          },
          docIdOverrides: { type: "prefix", prefix: "compliantReporting" },
        },
      ],
      "US_TN",
    );

    expect(summary.totals.imported).toBe(1);
    expect(ts.importedDocs["opportunities"]).toEqual([
      expect.objectContaining({ externalId: "ABC" }),
    ]);
  });
});

describe("runBackfill — template config + invocation sourceCollection", () => {
  const savedRate = process.env["BACKFILL_IMPORT_RATE_PER_SEC"];

  beforeEach(() => {
    process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = "0";
    delete process.env["BACKFILL_PRUNE_STALE"];
  });

  afterEach(() => {
    if (savedRate === undefined)
      delete process.env["BACKFILL_IMPORT_RATE_PER_SEC"];
    else process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = savedRate;
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  it("instantiates a template config from the invocation sourceCollection", async () => {
    // The path the opportunity ETL trigger takes: the named Firestore source
    // imports into the shared `opportunities` target, prefixed and stamped.
    firestoreHolder.current = makeFirestore({
      "US_TN-compliantReportingReferrals": [
        {
          id: "US_TN_ABC",
          data: {
            externalId: "ABC",
            opportunityType: "compliantReporting",
            stateCode: "US_TN",
          },
        },
      ],
    });
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [
        {
          name: "opportunities",
          fields: ["externalId", "opportunityType", "stateCode"],
        },
      ],
      undefined,
      "US_TN-compliantReportingReferrals",
    );

    const imported = ts.importedDocs["opportunities"] ?? [];
    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({
      id: "US_TN-compliantReportingReferrals_US_TN_ABC",
      externalId: "ABC",
      opportunityType: "compliantReporting",
      stateCode: "US_TN",
      sourceCollection: "US_TN-compliantReportingReferrals",
    });
    // Prune scoped to just this source's partition.
    expect(ts.exportOptions).toEqual([
      {
        name: "opportunities",
        filter_by: "sourceCollection:=US_TN-compliantReportingReferrals",
      },
    ]);
    expect(summary.totals).toEqual({
      scanned: 1,
      imported: 1,
      failed: 0,
      deleted: 0,
    });
  });

  it("a bare invocation of the template (no sourceCollection) scans the target name and returns zero imports", async () => {
    // A caller mistake surfaces as `{ imported: 0 }` rather than an error —
    // safe, because the prune's empty-scan valve blocks any delete.
    firestoreHolder.current = makeFirestore({});
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [{ name: "opportunities", fields: ["externalId"] }],
      undefined,
      undefined,
    );
    expect(summary.totals).toEqual({
      scanned: 0,
      imported: 0,
      failed: 0,
      deleted: 0,
    });
  });
});

describe("runBackfill — merging user updates onto the record", () => {
  beforeEach(() => {
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  const OPPORTUNITY_CONFIG = {
    name: "opportunities",
    fields: ["stateCode", "externalId", "opportunityType", "isEligible"],
    docIdOverrides: {
      type: "fields" as const,
      fields: ["stateCode", "externalId", "opportunityType", "opportunityId"],
      lowercaseFields: ["stateCode"],
    },
    mergeSources: [
      {
        sourceCollection: "clientOpportunityUpdates",
        collectionGroup: true,
        fields: ["denial", "submitted"],
      },
    ],
  };

  it("merges the officer's action onto the ETL-sourced opportunity", async () => {
    firestoreHolder.current = makeFirestore(
      {
        "US_TN-compliantReportingReferrals": [
          {
            id: "us_tn_123",
            data: {
              stateCode: "US_TN",
              externalId: "123",
              opportunityType: "usTnExpiration",
              isEligible: true,
            },
          },
        ],
      },
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_123/clientOpportunityUpdates/usTnExpiration",
            data: { denial: { reasons: ["X"] }, submitted: { by: "o@e.com" } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [OPPORTUNITY_CONFIG],
      "US_TN",
      "US_TN-compliantReportingReferrals",
    );

    // One document carrying both halves.
    expect(ts.importedDocs["opportunities"]).toEqual([
      expect.objectContaining({
        id: "us_tn_123_usTnExpiration",
        isEligible: true,
        opportunityType: "usTnExpiration",
        denial: { reasons: ["X"] },
        submitted: { by: "o@e.com" },
      }),
    ]);
  });

  it("leaves update fields off an opportunity nobody has acted on", async () => {
    firestoreHolder.current = makeFirestore(
      {
        "US_TN-compliantReportingReferrals": [
          {
            id: "us_tn_999",
            data: {
              stateCode: "US_TN",
              externalId: "999",
              opportunityType: "usTnExpiration",
              isEligible: true,
            },
          },
        ],
      },
      { clientOpportunityUpdates: [] },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [OPPORTUNITY_CONFIG],
      "US_TN",
      "US_TN-compliantReportingReferrals",
    );

    const [doc] = ts.importedDocs["opportunities"];
    expect(doc).not.toHaveProperty("denial");
    expect(doc).not.toHaveProperty("submitted");
  });

  it("matches a multi-instance opportunity whose Firestore doc id differs from the composed id", async () => {
    // The Oregon shape: the ETL keys the document `us_or_1234_<opportunityId>`,
    // but `externalId` on the document is still the person's id. Composing from
    // fields rather than parsing the doc id is what makes this line up with the
    // update path `clientUpdatesV2/us_or_1234/.../usOrEarnedDischarge_span2`.
    firestoreHolder.current = makeFirestore(
      {
        "US_OR-earnedDischargeReferrals": [
          {
            id: "us_or_1234_span2",
            data: {
              stateCode: "US_OR",
              externalId: "1234",
              opportunityType: "usOrEarnedDischarge",
              opportunityId: "span2",
              isEligible: true,
            },
          },
        ],
      },
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_or_1234/clientOpportunityUpdates/usOrEarnedDischarge_span2",
            data: { denial: { reasons: ["OR"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [OPPORTUNITY_CONFIG],
      "US_OR",
      "US_OR-earnedDischargeReferrals",
    );

    expect(ts.importedDocs["opportunities"]).toEqual([
      expect.objectContaining({
        id: "us_or_1234_usOrEarnedDischarge_span2",
        denial: { reasons: ["OR"] },
      }),
    ]);
  });

  it("preserves externalId casing so mixed-case person ids still match", async () => {
    // Person record ids are `<lowercase state>_<externalId>` with the external
    // id left as-is (us_ne_RES001), so only stateCode may be lowercased.
    firestoreHolder.current = makeFirestore(
      {
        "US_NE-goodTimeReferrals": [
          {
            id: "us_ne_RES001",
            data: {
              stateCode: "US_NE",
              externalId: "RES001",
              opportunityType: "usNeGoodTimeRestoration",
              isEligible: true,
            },
          },
        ],
      },
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_ne_RES001/clientOpportunityUpdates/usNeGoodTimeRestoration",
            data: { submitted: { by: "o@e.com" } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([OPPORTUNITY_CONFIG], "US_NE", "US_NE-goodTimeReferrals");

    expect(ts.importedDocs["opportunities"]).toEqual([
      expect.objectContaining({
        id: "us_ne_RES001_usNeGoodTimeRestoration",
        submitted: { by: "o@e.com" },
      }),
    ]);
  });

  it("ignores an update whose opportunity is no longer in the ETL source", async () => {
    // Merge docs only decorate; they never create a Typesense document, so a
    // dropped opportunity stays dropped and the prune stays correct.
    firestoreHolder.current = makeFirestore(
      { "US_TN-compliantReportingReferrals": [] },
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_123/clientOpportunityUpdates/usTnExpiration",
            data: { denial: { reasons: ["X"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill(
      [OPPORTUNITY_CONFIG],
      "US_TN",
      "US_TN-compliantReportingReferrals",
    );

    expect(ts.importedDocs["opportunities"]).toBeUndefined();
    expect(summary.totals.imported).toBe(0);
  });

  it("skips updates belonging to a different state when the run is scoped", async () => {
    firestoreHolder.current = makeFirestore(
      {
        "US_TN-compliantReportingReferrals": [
          {
            id: "us_tn_123",
            data: {
              stateCode: "US_TN",
              externalId: "123",
              opportunityType: "usTnExpiration",
              isEligible: true,
            },
          },
        ],
      },
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_id_123/clientOpportunityUpdates/usTnExpiration",
            data: { denial: { reasons: ["WRONG STATE"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [OPPORTUNITY_CONFIG],
      "US_TN",
      "US_TN-compliantReportingReferrals",
    );

    const [doc] = ts.importedDocs["opportunities"];
    expect(doc).not.toHaveProperty("denial");
  });

  it("merges preferredName onto a person record by record id", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [
        {
          id: "us_tn_123",
          data: { stateCode: "US_TN", personExternalId: "123" },
        },
      ],
      clientUpdatesV2: [
        { id: "us_tn_123", data: { preferredName: "Bo", stateCode: "us_tn" } },
      ],
    });
    const ts = makeTypesense({ clients: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([
      {
        name: "clients",
        fields: ["stateCode", "personExternalId"],
        mergeSources: [
          { sourceCollection: "clientUpdatesV2", fields: ["preferredName"] },
        ],
      },
    ]);

    expect(ts.importedDocs["clients"]).toEqual([
      expect.objectContaining({ id: "us_tn_123", preferredName: "Bo" }),
    ]);
  });

  it("does not let a merge field overwrite the composed id", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "us_tn_123", data: { stateCode: "US_TN" } }],
      clientUpdatesV2: [
        { id: "us_tn_123", data: { preferredName: "Bo", id: "hijacked" } },
      ],
    });
    const ts = makeTypesense({ clients: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([
      {
        name: "clients",
        fields: ["stateCode"],
        mergeSources: [
          {
            sourceCollection: "clientUpdatesV2",
            fields: ["preferredName", "id"],
          },
        ],
      },
    ]);

    const [doc] = ts.importedDocs["clients"];
    expect(doc["id"]).toBe("us_tn_123");
  });
});

// The merge map is no use as a probe here: the post-read filter drops
// out-of-state entries either way. So these tests count what the query
// returned.
describe("runBackfill — how much of a merge source a run reads", () => {
  beforeEach(() => {
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  const OPPORTUNITY_CONFIG = {
    name: "opportunities",
    fields: ["stateCode", "externalId", "opportunityType"],
    docIdOverrides: {
      type: "fields" as const,
      fields: ["stateCode", "externalId", "opportunityType", "opportunityId"],
      lowercaseFields: ["stateCode"],
    },
  };

  const SOURCE = "US_TN-someOpportunityReferrals";

  const TN_OPPORTUNITY = {
    id: "us_tn_123",
    data: {
      stateCode: "US_TN",
      externalId: "123",
      opportunityType: "usXxSomeOpportunity",
    },
  };

  // `stateCode` is omitted unless given, which is the shape of an update
  // document not written since the writers began to stamp it.
  function updateDoc(
    recordId: string,
    denialReason: string,
    stateCode?: string,
  ) {
    return {
      path: `clientUpdatesV2/${recordId}/clientOpportunityUpdates/usXxSomeOpportunity`,
      data: {
        denial: { reasons: [denialReason] },
        ...(stateCode && { stateCode }),
      },
    };
  }

  function mergeSources(hasStateCode: boolean) {
    return [
      {
        sourceCollection: "clientOpportunityUpdates",
        collectionGroup: true,
        ...(hasStateCode && { hasStateCode: true }),
        fields: ["denial"],
      },
    ];
  }

  // Counts every document a collection-group query RETURNS, which is the number
  // Firestore bills for.
  function countingReads(base: FakeFirestore) {
    const counts = { group: 0, byCollection: {} as Record<string, number> };
    return {
      counts,
      db: {
        collection: (name: string) => {
          const wrap = (inner: FakeQuery): FakeQuery => ({
            ...inner,
            where: (...args) => wrap(inner.where(...args)),
            orderBy: (...args) => wrap(inner.orderBy(...args)),
            limit: (...args) => wrap(inner.limit(...args)),
            startAfter: (...args) => wrap(inner.startAfter(...args)),
            select: (...args) => wrap(inner.select(...args)),
            get: async () => {
              const snapshot = await inner.get();
              counts.byCollection[name] =
                (counts.byCollection[name] ?? 0) + snapshot.docs.length;
              return snapshot;
            },
          });
          return wrap(base.collection(name));
        },
        collectionGroup: (name: string) => {
          const q = base.collectionGroup(name);
          const wrap = (inner: FakeQuery): FakeQuery => ({
            ...inner,
            where: (...args) => wrap(inner.where(...args)),
            orderBy: (...args) => wrap(inner.orderBy(...args)),
            limit: (...args) => wrap(inner.limit(...args)),
            startAfter: (...args) => wrap(inner.startAfter(...args)),
            select: (...args) => wrap(inner.select(...args)),
            get: async () => {
              const snapshot = await inner.get();
              counts.group += snapshot.docs.length;
              return snapshot;
            },
          });
          return wrap(q);
        },
      } satisfies FakeFirestore,
    };
  }

  it("reads only the scoped state's updates when the source carries stateCode", async () => {
    const { counts, db } = countingReads(
      makeFirestore(
        { [SOURCE]: [TN_OPPORTUNITY] },
        {
          clientOpportunityUpdates: [
            updateDoc("us_tn_123", "IN SCOPE", "US_TN"),
            updateDoc("us_id_123", "OTHER STATE", "US_ID"),
            updateDoc("us_ix_999", "OTHER STATE", "US_IX"),
          ],
        },
      ),
    );
    firestoreHolder.current = db;
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [{ ...OPPORTUNITY_CONFIG, mergeSources: mergeSources(true) }],
      "US_TN",
      SOURCE,
    );

    // One of three, not three read and two thrown away.
    expect(counts.group).toBe(1);
    const [doc] = ts.importedDocs["opportunities"];
    expect(doc).toMatchObject({ denial: { reasons: ["IN SCOPE"] } });
  });

  it("does not merge an update written before stateCode was stamped on it", async () => {
    // The accepted cost of the server-side filter, pinned so that the day it
    // starts to matter, this test says it was a decision. Applies to these
    // subcollection documents only: `clientUpdatesV2` sets no `hasStateCode`,
    // so its scan stays unfiltered and drops nothing.
    const { counts, db } = countingReads(
      makeFirestore(
        { [SOURCE]: [TN_OPPORTUNITY] },
        {
          clientOpportunityUpdates: [updateDoc("us_tn_123", "OLD DENIAL")],
        },
      ),
    );
    firestoreHolder.current = db;
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [{ ...OPPORTUNITY_CONFIG, mergeSources: mergeSources(true) }],
      "US_TN",
      SOURCE,
    );

    expect(counts.group).toBe(0);
    const [doc] = ts.importedDocs["opportunities"];
    expect(doc).not.toHaveProperty("denial");
  });

  it("reads the whole group and filters after when the source carries no stateCode", async () => {
    // Without the flag the post-read filter is the only scope check: correct,
    // expensive, and it DOES merge the un-stamped document.
    const { counts, db } = countingReads(
      makeFirestore(
        { [SOURCE]: [TN_OPPORTUNITY] },
        {
          clientOpportunityUpdates: [
            updateDoc("us_tn_123", "OLD DENIAL"),
            updateDoc("us_id_123", "OTHER STATE", "US_ID"),
          ],
        },
      ),
    );
    firestoreHolder.current = db;
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [{ ...OPPORTUNITY_CONFIG, mergeSources: mergeSources(false) }],
      "US_TN",
      SOURCE,
    );

    expect(counts.group).toBe(2);
    const [doc] = ts.importedDocs["opportunities"];
    expect(doc).toMatchObject({ denial: { reasons: ["OLD DENIAL"] } });
  });

  it("bounds a lowercase-stateCode merge source to the scoped state", async () => {
    // `clientUpdatesV2` stores `recordId.slice(0, 5)` — lowercase — so a
    // filter asking only for `US_TN` would match nothing and silently drop
    // every preferredName. ~238k documents, scanned once per person
    // collection, so the difference is not marginal.
    const { counts, db } = countingReads(
      makeFirestore({
        clients: [
          {
            id: "us_tn_123",
            data: { stateCode: "US_TN", personExternalId: "123" },
          },
        ],
        clientUpdatesV2: [
          {
            id: "us_tn_123",
            data: { stateCode: "us_tn", preferredName: "Bo" },
          },
          {
            id: "us_id_999",
            data: { stateCode: "us_id", preferredName: "Al" },
          },
        ],
      }),
    );
    firestoreHolder.current = db;
    const ts = makeTypesense({ clients: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [
        {
          name: "clients",
          fields: ["stateCode", "personExternalId"],
          mergeSources: [
            {
              sourceCollection: "clientUpdatesV2",
              hasStateCode: true,
              fields: ["preferredName"],
            },
          ],
        },
      ],
      "US_TN",
    );

    // One of two read, not two read and one discarded.
    expect(counts.byCollection["clientUpdatesV2"]).toBe(1);
    // ...and the merge still lands, which asking for the wrong case would break.
    expect(ts.importedDocs["clients"]).toEqual([
      expect.objectContaining({ id: "us_tn_123", preferredName: "Bo" }),
    ]);
  });

  it("fetches only the picked fields from a merge document", async () => {
    const selectCalls: string[][] = [];
    firestoreHolder.current = makeFirestore(
      { [SOURCE]: [TN_OPPORTUNITY] },
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_123/clientOpportunityUpdates/usXxSomeOpportunity",
            data: {
              stateCode: "US_TN",
              denial: { reasons: ["X"] },
              lastViewed: { by: "officer@example.com" },
            },
          },
        ],
      },
      { onSelect: (fields) => selectCalls.push(fields) },
    );
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill(
      [{ ...OPPORTUNITY_CONFIG, mergeSources: mergeSources(true) }],
      "US_TN",
      SOURCE,
    );

    expect(selectCalls).toContainEqual(["denial"]);
    const [doc] = ts.importedDocs["opportunities"];
    expect(doc).toMatchObject({ denial: { reasons: ["X"] } });
    expect(doc).not.toHaveProperty("lastViewed");
  });
});

describe("runBackfill — person references and scope", () => {
  beforeEach(() => {
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  const PERSON_LOOKUP_KEY = {
    type: "fields" as const,
    fields: ["stateCode", "externalId"],
    lowercaseFields: ["stateCode"],
  };

  const OPPORTUNITY_CONFIG = {
    name: "opportunities",
    fields: ["stateCode", "externalId", "opportunityType"],
    docIdOverrides: {
      type: "fields" as const,
      fields: ["stateCode", "externalId", "opportunityType"],
      lowercaseFields: ["stateCode"],
    },
    referenceFields: [
      { into: "clientDocId", ...PERSON_LOOKUP_KEY },
      { into: "residentDocId", ...PERSON_LOOKUP_KEY },
    ].map(({ into, fields, lowercaseFields }) => ({
      into,
      fields,
      lowercaseFields,
    })),
    mergeSources: [
      {
        sourceCollection: "clients",
        lookupKey: PERSON_LOOKUP_KEY,
        hasStateCode: true,
        fields: [
          "officerId",
          { from: "district", into: "locationId" },
          { value: "SUPERVISION", into: "system" },
        ],
      },
      {
        sourceCollection: "residents",
        lookupKey: PERSON_LOOKUP_KEY,
        hasStateCode: true,
        fields: [
          "officerId",
          { from: "facilityId", into: "locationId" },
          { value: "INCARCERATION", into: "system" },
        ],
      },
    ],
  };

  const opportunityDoc = (externalId: string) => ({
    id: `us_tn_${externalId}`,
    data: {
      stateCode: "US_TN",
      externalId,
      opportunityType: "usTnExpiration",
    },
  });

  async function run(
    collections: Parameters<typeof makeFirestore>[0],
  ): Promise<Record<string, unknown>[]> {
    firestoreHolder.current = makeFirestore(collections);
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;
    await runBackfill([OPPORTUNITY_CONFIG], "US_TN", "US_TN-expirations");
    return ts.importedDocs["opportunities"];
  }

  // Both references take the SAME composed value, so one always dangles — and a
  // dangling reference is excluded from join filters.
  it("composes both reference fields from the opportunity's own fields", async () => {
    const [doc] = await run({
      "US_TN-expirations": [opportunityDoc("123")],
    });

    expect(doc["clientDocId"]).toBe("us_tn_123");
    expect(doc["residentDocId"]).toBe("us_tn_123");
  });

  it("composes references even when no person record exists", async () => {
    const [doc] = await run({
      "US_TN-expirations": [opportunityDoc("404")],
    });

    expect(doc["clientDocId"]).toBe("us_tn_404");
    expect(doc["system"]).toBeUndefined();
  });

  it("merges a client's scope, renaming district onto locationId", async () => {
    const [doc] = await run({
      "US_TN-expirations": [opportunityDoc("123")],
      clients: [
        {
          id: "us_tn_123",
          data: {
            stateCode: "US_TN",
            officerId: "OFFICER_07",
            district: "DISTRICT_3",
          },
        },
      ],
    });

    expect(doc["officerId"]).toBe("OFFICER_07");
    expect(doc["locationId"]).toBe("DISTRICT_3");
    expect(doc["system"]).toBe("SUPERVISION");
    expect(doc["district"]).toBeUndefined();
  });

  it("merges a resident's scope, renaming facilityId onto the same field", async () => {
    const [doc] = await run({
      "US_TN-expirations": [opportunityDoc("456")],
      residents: [
        {
          id: "us_tn_456",
          data: {
            stateCode: "US_TN",
            officerId: "OFFICER_R2",
            facilityId: "FACILITY_9",
          },
        },
      ],
    });

    expect(doc["locationId"]).toBe("FACILITY_9");
    expect(doc["system"]).toBe("INCARCERATION");
  });

  it("stamps system from the person collection that matched, not from the source", async () => {
    const docs = await run({
      "US_TN-expirations": [opportunityDoc("123"), opportunityDoc("456")],
      clients: [
        { id: "us_tn_123", data: { stateCode: "US_TN", district: "D1" } },
      ],
      residents: [
        { id: "us_tn_456", data: { stateCode: "US_TN", facilityId: "F1" } },
      ],
    });

    const bySystem = Object.fromEntries(
      docs.map((d) => [d["id"], d["system"]]),
    );
    expect(bySystem["us_tn_123_usTnExpiration"]).toBe("SUPERVISION");
    expect(bySystem["us_tn_456_usTnExpiration"]).toBe("INCARCERATION");
  });

  it("lets one person record decorate several of that person's opportunities", async () => {
    firestoreHolder.current = makeFirestore({
      "US_TN-expirations": [
        {
          id: "us_tn_123_a",
          data: {
            stateCode: "US_TN",
            externalId: "123",
            opportunityType: "typeA",
          },
        },
        {
          id: "us_tn_123_b",
          data: {
            stateCode: "US_TN",
            externalId: "123",
            opportunityType: "typeB",
          },
        },
      ],
      clients: [
        {
          id: "us_tn_123",
          data: { stateCode: "US_TN", district: "DISTRICT_3" },
        },
      ],
    });
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([OPPORTUNITY_CONFIG], "US_TN", "US_TN-expirations");

    const docs = ts.importedDocs["opportunities"];
    expect(docs).toHaveLength(2);
    expect(docs.every((d) => d["locationId"] === "DISTRICT_3")).toBe(true);
  });

  it("does not create a document for a person with no opportunity", async () => {
    const docs = await run({
      "US_TN-expirations": [],
      clients: [
        { id: "us_tn_999", data: { stateCode: "US_TN", district: "D9" } },
      ],
    });

    expect(docs ?? []).toHaveLength(0);
  });

  // The opportunity backfill is ALWAYS state-scoped: the ETL trigger fires per
  // state and posts { stateCode, sourceCollection }. The person merge sources
  // now filter Firestore by stateCode too, so the risk is that the two filters
  // interact and the scope silently arrives empty — which would leave the
  // minted key's OR matching neither side, and the rows invisible.
  it("still merges scope under a state-scoped run, and ignores other states", async () => {
    firestoreHolder.current = makeFirestore({
      "US_TN-expirations": [
        opportunityDoc("123"),
        // Same source, different state. Must not be imported at all.
        {
          id: "us_nd_999",
          data: {
            stateCode: "US_ND",
            externalId: "999",
            opportunityType: "usTnExpiration",
          },
        },
      ],
      clients: [
        {
          id: "us_tn_123",
          data: {
            stateCode: "US_TN",
            officerId: "OFFICER_07",
            district: "DISTRICT_3",
          },
        },
        {
          id: "us_nd_999",
          data: {
            stateCode: "US_ND",
            officerId: "OFFICER_ND",
            district: "DISTRICT_9",
          },
        },
      ],
    });
    const ts = makeTypesense({ opportunities: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([OPPORTUNITY_CONFIG], "US_TN", "US_TN-expirations");

    const docs = ts.importedDocs["opportunities"];
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      id: "us_tn_123_usTnExpiration",
      clientDocId: "us_tn_123",
      officerId: "OFFICER_07",
      locationId: "DISTRICT_3",
      system: "SUPERVISION",
    });
  });

  it("never lets a merged scope field clobber the composed id", async () => {
    const [doc] = await run({
      "US_TN-expirations": [opportunityDoc("123")],
      clients: [
        {
          id: "us_tn_123",
          data: { stateCode: "US_TN", district: "D1", id: "hijacked" },
        },
      ],
    });

    expect(doc["id"]).toBe("us_tn_123_usTnExpiration");
  });
});

describe("runBackfill — a subcollection group source", () => {
  beforeEach(() => {
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  const UPDATES_CONFIG = {
    name: "opportunityUpdates",
    sourceCollection: "clientOpportunityUpdates",
    collectionGroup: true,
    fields: ["denial", "lastViewed", "stateCode"],
    docIdOverrides: { type: "path" as const },
    transform: "opportunityUpdate" as const,
  };

  // Every person has a `clientOpportunityUpdates/usTnExpiration`, so the
  // Firestore doc id alone is not unique — only the path carries the person.
  it("keys documents by path, not by Firestore doc id", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_111/clientOpportunityUpdates/usTnExpiration",
            data: { stateCode: "US_TN", denial: { reasons: ["X"] } },
          },
          {
            path: "clientUpdatesV2/us_tn_222/clientOpportunityUpdates/usTnExpiration",
            data: { stateCode: "US_TN", denial: { reasons: ["Y"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([UPDATES_CONFIG]);

    expect(ts.importedDocs["opportunityUpdates"].map((d) => d["id"])).toEqual([
      "us_tn_111_usTnExpiration",
      "us_tn_222_usTnExpiration",
    ]);
  });

  it("derives the queryable fields and the self-referential parent id", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_111/clientOpportunityUpdates/usTnExpiration",
            data: { stateCode: "US_TN", denial: { reasons: ["X"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([UPDATES_CONFIG]);

    const [doc] = ts.importedDocs["opportunityUpdates"];
    expect(doc).toMatchObject({
      id: "us_tn_111_usTnExpiration",
      // Equal to the id by construction, which is what lets the reference
      // resolve without a lookup.
      opportunityDocId: "us_tn_111_usTnExpiration",
      updateStatus: "DENIED",
      hasOfficerAction: true,
    });
  });

  it("marks a view-only update as no action, which is what keeps the fetch small", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_111/clientOpportunityUpdates/usTnExpiration",
            data: {
              stateCode: "US_TN",
              lastViewed: { date: { seconds: 1_700_000_000 }, by: "o@e.gov" },
            },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([UPDATES_CONFIG]);

    const [doc] = ts.importedDocs["opportunityUpdates"];
    expect(doc["hasOfficerAction"]).toBe(false);
    expect(doc["updateStatus"]).toBe("NONE");
    expect(doc["lastViewedTimestamp"]).toBe(1_700_000_000);
  });

  it("pages a group by PATH and advances its cursor", async () => {
    // A group's id-ordered pagination orders by full path, not by the trailing
    // doc id — which is identical across people here. If the cursor did not
    // advance, this would loop or drop documents.
    process.env["BACKFILL_BATCH_SIZE"] = "2";
    const people = [
      "us_tn_111",
      "us_tn_222",
      "us_tn_333",
      "us_tn_444",
      "us_tn_555",
    ];
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: people.map((recordId) => ({
          path: `clientUpdatesV2/${recordId}/clientOpportunityUpdates/usTnExpiration`,
          data: { stateCode: "US_TN", denial: { reasons: ["X"] } },
        })),
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    const summary = await runBackfill([UPDATES_CONFIG]);

    expect(ts.importedDocs["opportunityUpdates"].map((d) => d["id"])).toEqual(
      people.map((recordId) => `${recordId}_usTnExpiration`),
    );
    expect(summary.totals.imported).toBe(5);
  });

  it("scopes a group run to one state server-side", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_tn_111/clientOpportunityUpdates/usTnExpiration",
            data: { stateCode: "US_TN", denial: { reasons: ["X"] } },
          },
          {
            path: "clientUpdatesV2/us_nd_999/clientOpportunityUpdates/usNdEarlyDischarge",
            data: { stateCode: "US_ND", denial: { reasons: ["Y"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([UPDATES_CONFIG], "US_TN");

    expect(ts.importedDocs["opportunityUpdates"].map((d) => d["id"])).toEqual([
      "us_tn_111_usTnExpiration",
    ]);
  });

  it("reads the state off the path when the document carries none", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_ar_1234/clientOpportunityUpdates/usArWorkerStatus",
            data: { denial: { reasons: ["X"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([UPDATES_CONFIG]);

    const [doc] = ts.importedDocs["opportunityUpdates"];
    expect(doc["stateCode"]).toBe("US_AR");
    expect(doc["updateStatus"]).toBe("DENIED");
  });

  it("keeps the document's own stateCode when it has one", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      {
        clientOpportunityUpdates: [
          {
            path: "clientUpdatesV2/us_ar_1234/clientOpportunityUpdates/usArWorkerStatus",
            data: { stateCode: "US_ND", denial: { reasons: ["X"] } },
          },
        ],
      },
    );
    const ts = makeTypesense({ opportunityUpdates: [] });
    typesenseHolder.current = ts.client;

    await runBackfill([UPDATES_CONFIG]);

    // The source of truth wins over the id, so this cannot quietly disagree
    // with the ETL.
    expect(ts.importedDocs["opportunityUpdates"][0]["stateCode"]).toBe("US_ND");
  });

  it("refuses to run on an unknown transform name", async () => {
    firestoreHolder.current = makeFirestore(
      {},
      { clientOpportunityUpdates: [] },
    );
    typesenseHolder.current = makeTypesense({ opportunityUpdates: [] }).client;

    // A typo in COLLECTIONS_JSON must stop the run, not import every document
    // without its derived fields.
    await expect(
      runBackfill([
        {
          ...UPDATES_CONFIG,
          transform: "nope" as unknown as typeof UPDATES_CONFIG.transform,
        },
      ]),
    ).rejects.toThrow(/Unknown transform/);
  });
});

describe("runBackfill — documents Typesense rejects", () => {
  const ENV_KEYS = [
    "BACKFILL_IMPORT_RATE_PER_SEC",
    "BACKFILL_PRUNE_STALE",
    "BACKFILL_BATCH_SIZE",
  ];
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
    process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = "0";
    process.env["BACKFILL_PRUNE_STALE"] = "false";
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  const missingField = (field: string) =>
    `Field \`${field}\` has been declared in the schema, but is not found in the document.`;

  it("counts a rejection, names its field, and leaves the document out", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID", officerId: "OFF1" } },
        { id: "b", data: { stateCode: "US_ID" } },
        { id: "c", data: { stateCode: "US_ID" } },
      ],
    });
    const ts = makeTypesense(
      { clients: [] },
      {
        rejectDoc: (doc) =>
          doc["officerId"] === undefined
            ? missingField("officerId")
            : undefined,
      },
    );
    typesenseHolder.current = ts.client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode", "officerId"] },
    ]);

    expect(ts.importedDocs["clients"]?.map((d) => d["id"])).toEqual(["a"]);

    expect(summary.totals).toEqual({
      scanned: 3,
      imported: 1,
      failed: 2,
      deleted: 0,
    });
    expect(summary.collections[0]?.rejections).toEqual([
      { message: missingField("officerId"), field: "officerId", count: 2 },
    ]);
  });

  it("adds the rejections from every page", async () => {
    process.env["BACKFILL_BATCH_SIZE"] = "1";
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID" } },
        { id: "b", data: { stateCode: "US_ID", officerId: "OFF1" } },
        { id: "c", data: { stateCode: "US_ID" } },
      ],
    });
    typesenseHolder.current = makeTypesense(
      { clients: [] },
      {
        rejectDoc: (doc) =>
          doc["officerId"] === undefined
            ? missingField("officerId")
            : undefined,
      },
    ).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode", "officerId"] },
    ]);

    expect(summary.collections[0]).toMatchObject({
      pages: 3,
      imported: 1,
      failed: 2,
      rejections: [
        { message: missingField("officerId"), field: "officerId", count: 2 },
      ],
    });
  });

  it("counts the whole batch when the import throws with no result lines", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID" } },
        { id: "b", data: { stateCode: "US_ID" } },
      ],
    });
    typesenseHolder.current = makeTypesense(
      { clients: [] },
      { importError: new Error("connect ECONNREFUSED") },
    ).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode"] },
    ]);

    expect(summary.collections[0]).toMatchObject({
      imported: 0,
      failed: 2,
      rejections: [{ message: "connect ECONNREFUSED", count: 2 }],
    });
  });

  it("keeps each distinct reason separate, highest count first", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID" } },
        { id: "b", data: { stateCode: "US_ID" } },
        { id: "c", data: { stateCode: "US_ID", kind: "other" } },
      ],
    });
    typesenseHolder.current = makeTypesense(
      { clients: [] },
      {
        rejectDoc: (doc) =>
          doc["kind"] === "other"
            ? missingField("locationId")
            : missingField("officerId"),
      },
    ).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode", "kind"] },
    ]);

    expect(summary.collections[0]?.rejections).toEqual([
      { message: missingField("officerId"), field: "officerId", count: 2 },
      { message: missingField("locationId"), field: "locationId", count: 1 },
    ]);
  });

  it("keeps each collection's rejections with that collection", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "a", data: { stateCode: "US_ID" } }],
      residents: [{ id: "b", data: { stateCode: "US_ID", kind: "resident" } }],
    });
    typesenseHolder.current = makeTypesense(
      { clients: [], residents: [] },
      {
        rejectDoc: (doc) =>
          doc["kind"] === "resident"
            ? missingField("facilityId")
            : missingField("officerId"),
      },
    ).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode"] },
      { name: "residents", fields: ["stateCode", "kind"] },
    ]);

    expect(summary.totals.failed).toBe(2);
    expect(
      summary.collections.map(({ name, rejections }) => ({ name, rejections })),
    ).toEqual([
      {
        name: "clients",
        rejections: [
          { message: missingField("officerId"), field: "officerId", count: 1 },
        ],
      },
      {
        name: "residents",
        rejections: [
          {
            message: missingField("facilityId"),
            field: "facilityId",
            count: 1,
          },
        ],
      },
    ]);
  });

  it("still reports the count when the message names no field", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "a", data: { stateCode: "US_ID" } }],
    });
    typesenseHolder.current = makeTypesense(
      { clients: [] },
      { rejectDoc: () => "Bad JSON." },
    ).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode"] },
    ]);

    expect(summary.totals.failed).toBe(1);
    expect(summary.collections[0]?.rejections).toEqual([
      { message: "Bad JSON.", count: 1 },
    ]);
  });

  it("reports nothing when every document imports", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [{ id: "a", data: { stateCode: "US_ID" } }],
    });
    typesenseHolder.current = makeTypesense({ clients: [] }).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode"] },
    ]);

    expect(summary.totals.failed).toBe(0);
    expect(summary.collections[0]?.rejections).toEqual([]);
  });
});

describe("runBackfill — scanned against what reached the index", () => {
  const savedRate = process.env["BACKFILL_IMPORT_RATE_PER_SEC"];
  const savedPrune = process.env["BACKFILL_PRUNE_STALE"];

  beforeEach(() => {
    process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = "0";
    process.env["BACKFILL_PRUNE_STALE"] = "false";
  });

  afterEach(() => {
    if (savedRate === undefined)
      delete process.env["BACKFILL_IMPORT_RATE_PER_SEC"];
    else process.env["BACKFILL_IMPORT_RATE_PER_SEC"] = savedRate;
    if (savedPrune === undefined) delete process.env["BACKFILL_PRUNE_STALE"];
    else process.env["BACKFILL_PRUNE_STALE"] = savedPrune;
    firestoreHolder.current = undefined;
    typesenseHolder.current = undefined;
  });

  it("reports scanned alongside imported on a clean run", async () => {
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "a", data: { stateCode: "US_ID" } },
        { id: "b", data: { stateCode: "US_ID" } },
      ],
    });
    typesenseHolder.current = makeTypesense({ clients: [] }).client;

    const summary = await runBackfill([
      { name: "clients", fields: ["stateCode"] },
    ]);

    expect(summary.collections[0]).toMatchObject({
      scanned: 2,
      distinctIds: 2,
      imported: 2,
      failed: 0,
    });
  });

  it("shows two documents collapsing onto one id as scanned above distinctIds", async () => {
    // Both documents compose the id us_id_001, and both imports succeed.
    firestoreHolder.current = makeFirestore({
      clients: [
        { id: "one", data: { stateCode: "US_ID", externalId: "001" } },
        { id: "two", data: { stateCode: "US_ID", externalId: "001" } },
      ],
    });
    typesenseHolder.current = makeTypesense({ clients: [] }).client;

    const summary = await runBackfill([
      {
        name: "clients",
        fields: ["stateCode", "externalId"],
        docIdOverrides: {
          type: "fields",
          fields: ["stateCode", "externalId"],
          lowercaseFields: ["stateCode"],
        },
      },
    ]);

    expect(summary.collections[0]).toMatchObject({
      scanned: 2,
      distinctIds: 1,
      imported: 2,
      failed: 0,
    });
  });
});
