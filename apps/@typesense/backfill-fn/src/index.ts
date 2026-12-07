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

// HTTP entry point for the typesense-backfill Cloud Function.
//
// Exported as the named `backfill` so CFv2's buildpack discovers it directly —
// no @google-cloud/functions-framework registration required. The TF resource's
// `entry_point = "backfill"` points at this export.
//
// Adapted from the upstream firestore-typesense-search extension's backfill
// function (https://github.com/typesense/firestore-typesense-search/blob/9f6343eefa6d5cf42747db84368c770e85de7241/functions/src/backfill.js).
// Differences vs the extension:
//   - HTTP-triggered (not Firestore-doc-triggered), so it can be invoked by
//     Cloud Scheduler on a cron, or manually via curl.
//   - Collection set is fixed at deploy-time via the COLLECTIONS_JSON env var
//     (sourced from TF). Specific collections can be selected per-invocation
//     by passing `{ "collections": ["clients", "residents"] }` in the body.
//   - No backfill-doc-status writeback; the function just returns a JSON
//     summary in the HTTP response.

import type { Request, Response } from "express";
import * as admin from "firebase-admin";

import { runBackfill } from "./backfill";
import { parseBackfillRequest } from "./backfillRequestSchema";
import { REJECTED_DOCUMENTS_EVENT, rejectedFields } from "./rejections";
import type {
  BackfillResult,
  BackfillSummary,
  CollectionConfig,
} from "./types";

// Init only once per cold start. The default app reads the configured
// Firestore database from process.env.FIRESTORE_DATABASE when set;
// `(default)` is the project's default DB.
admin.initializeApp();

// The event name on the log entry that backfill writes when two or more
// documents in a collection compose the same Typesense id. Use it to filter in
// Logs Explorer.
export const COLLIDED_IDS_EVENT = "typesense_backfill_collided_ids";

function parseCollectionsJson(): CollectionConfig[] | { error: string } {
  const raw = process.env["COLLECTIONS_JSON"] ?? "[]";
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { error: "COLLECTIONS_JSON is not an array" };
    }
    return parsed as CollectionConfig[];
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { error: `COLLECTIONS_JSON env var is not valid JSON: ${message}` };
  }
}

/**
 * Writes one JSON log line, which Cloud Run parses into jsonPayload so that
 * Logs Explorer can filter on jsonPayload.event. The line holds field names
 * and counts only, because a rejected document is a person record.
 */
function reportRejectedDocuments(
  summary: BackfillSummary,
  stateCode: string | undefined,
): void {
  const collections = summary.collections
    .filter((collection) => collection.failed > 0)
    .map(({ name, scanned, failed, rejections }) => ({
      name,
      scanned,
      failed,
      fields: rejectedFields(rejections),
      reasons: rejections,
    }));

  console.error(
    JSON.stringify({
      severity: "ERROR",
      event: REJECTED_DOCUMENTS_EVENT,
      message:
        `Typesense rejected ${summary.totals.failed} of ${summary.totals.scanned} document(s) in ` +
        collections
          .map(({ name, fields }) =>
            fields.length ? `${name} (field(s): ${fields.join(", ")})` : name,
          )
          .join(", "),
      stateCode: stateCode ?? null,
      collections,
      totals: summary.totals,
    }),
  );
}

/**
 * Writes one JSON log line for the collections whose documents composed fewer
 * distinct ids than documents scanned. Each lost document is overwritten in
 * Typesense by another with the same id, and the import reports both as
 * successes. The line holds counts only, because a composed id contains a
 * person's external id.
 */
function reportCollidedIds(
  collided: BackfillResult[],
  stateCode: string | undefined,
): void {
  const collections = collided.map(({ name, scanned, distinctIds }) => ({
    name,
    scanned,
    distinctIds,
    overwritten: scanned - distinctIds,
  }));

  console.error(
    JSON.stringify({
      severity: "ERROR",
      event: COLLIDED_IDS_EVENT,
      message:
        "Documents composed the same Typesense id, so some overwrote others, in " +
        collections
          .map(
            ({ name, overwritten }) => `${name} (${overwritten} overwritten)`,
          )
          .join(", "),
      stateCode: stateCode ?? null,
      collections,
    }),
  );
}

export async function backfill(req: Request, res: Response): Promise<void> {
  const startedAt = Date.now();

  const parsed = parseCollectionsJson();
  if ("error" in parsed) {
    res.status(500).json({ error: parsed.error });
    return;
  }
  const allCollections = parsed;

  const parsedBody = parseBackfillRequest(req.body);
  if ("error" in parsedBody) {
    res.status(400).json({ error: parsedBody.error });
    return;
  }
  const { collections, stateCode, sourceCollection, system } =
    parsedBody.request;

  // Optional per-invocation filter: POST `{ "collections": ["clients"] }` to
  // backfill only a subset. Omit to backfill everything in COLLECTIONS_JSON.
  const filter = collections && new Set(collections);
  const targets = filter
    ? allCollections.filter((c) => filter.has(c.name))
    : allCollections;

  if (!targets.length) {
    res.status(400).json({
      error: filter
        ? `No matching collections in COLLECTIONS_JSON for filter: ${[...filter].join(",")}`
        : "COLLECTIONS_JSON is empty — nothing to backfill",
    });
    return;
  }

  console.info(
    `[backfill] starting${stateCode ? ` (state=${stateCode})` : ""}${sourceCollection ? ` (source=${sourceCollection})` : ""}${system ? ` (system=${system})` : ""}: ${targets
      .map((c) => c.name)
      .join(", ")}`,
  );

  try {
    const result = await runBackfill(
      targets,
      stateCode,
      sourceCollection,
      system,
    );
    const durationMs = Date.now() - startedAt;
    console.info(
      `[backfill] complete${stateCode ? ` (state=${stateCode})` : ""}${sourceCollection ? ` (source=${sourceCollection})` : ""} in ${durationMs}ms`,
      result,
    );

    const body = {
      durationMs,
      stateCode: stateCode ?? null,
      sourceCollection: sourceCollection ?? null,
      system: system ?? null,
      ...result,
    };

    // A run that drops any document fails, so the caller sees the loss. Both
    // causes keep failing on retry: a schema mismatch until someone fixes the
    // schema, and a collision until someone fixes docIdOverrides.
    const collided = result.collections.filter(
      (collection) => collection.distinctIds < collection.scanned,
    );
    if (result.totals.failed > 0 || collided.length > 0) {
      if (result.totals.failed > 0) reportRejectedDocuments(result, stateCode);
      if (collided.length > 0) reportCollidedIds(collided, stateCode);
      res.status(500).json(body);
      return;
    }

    res.status(200).json(body);
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.error(
      `[backfill] failed${stateCode ? ` (state=${stateCode})` : ""} after ${durationMs}ms`,
      err,
    );
    res.status(500).json({ error: message, stack, durationMs });
  }
}
