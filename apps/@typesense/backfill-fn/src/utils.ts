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

// The per-page steps of a backfill: project a Firestore doc and import a batch.

import { composeDocIdFromFields, type FirestoreDoc } from "~@typesense/client";

import { projectFields } from "./projection";
import { tallyRejection } from "./rejections";
import { parseImportResponse } from "./responses";
import type {
  ImportEntry,
  MergeSet,
  Projection,
  RunContext,
  TypesenseImportError,
} from "./types";

const UNNAMED_REJECTION = "(no error message)";

export function projectWithMerges(
  data: FirestoreDoc,
  id: string,
  {
    fields,
    constantFields,
    derivedFields,
    referenceFields,
    transform,
  }: Projection,
  mergeSets: MergeSet[],
): FirestoreDoc {
  const projected = projectFields(
    data,
    fields,
    id,
    constantFields,
    derivedFields,
    referenceFields,
    transform,
  );

  // Merged fields win over the ETL projection: the officer's action is the
  // newer truth for the fields it owns.
  let merged: FirestoreDoc | undefined;
  for (const { source, docs } of mergeSets) {
    // No lookupKey: keyed by the target's own id. See MergeSource.
    const key = source.lookupKey
      ? composeDocIdFromFields(
          data,
          source.lookupKey.fields,
          source.lookupKey.lowercaseFields,
        )
      : id;
    const hit = key === undefined ? undefined : docs.get(key);
    if (hit) merged = { ...merged, ...hit };
  }
  // `id` re-applied last so a stray merge field can't clobber it, matching
  // projectFields' own protection.
  return merged ? { ...projected, ...merged, id } : projected;
}

/**
 * Imports one batch and adds each rejected document to rejectionCounts, keyed
 * by the rejection message.
 */
export async function importBatch(
  { client, limiter }: RunContext,
  name: string,
  docs: FirestoreDoc[],
  tag: string,
  rejectionCounts: Map<string, number>,
): Promise<{ imported: number; failed: number }> {
  // Gate every import through the shared limiter so the combined request
  // rate across all concurrent collections doesn't overwhelm the shared
  // Typesense cluster (which also serves live search). No-op when disabled.
  await limiter.take();
  const startedAt = Date.now();

  let entries: ImportEntry[];
  try {
    entries = parseImportResponse(
      await client
        .collections(name)
        .documents()
        .import(docs, { action: "upsert" }),
    );
  } catch (err) {
    // The client throws when any document fails, and attaches the result for
    // every document in the batch, successes included, as importResults.
    const importErr = err as TypesenseImportError;
    if (!Array.isArray(importErr.importResults)) {
      const message = importErr.message || UNNAMED_REJECTION;
      console.error(
        `${tag} batch import threw (size=${docs.length}` +
          `${importErr.httpStatus ? `, httpStatus=${importErr.httpStatus}` : ""}): ${message}`,
      );
      tallyRejection(rejectionCounts, message, docs.length);
      return { imported: 0, failed: docs.length };
    }
    entries = importErr.importResults;
  } finally {
    // The Typesense load balancer's request log records the same request by
    // its start time, so a slow import can be found there and in the
    // cluster's logs.
    console.log(
      `${tag} import of ${docs.length} doc(s) started ${new Date(startedAt).toISOString()}, took ${Date.now() - startedAt}ms`,
    );
  }

  // Log messages and counts only. A failed result line carries the rejected
  // document, which is a person record.
  const batchRejectionCounts = new Map<string, number>();
  let imported = 0;
  for (const entry of entries) {
    if (entry.success) imported += 1;
    else tallyRejection(batchRejectionCounts, entry.error ?? UNNAMED_REJECTION);
  }
  const failed = entries.length - imported;
  if (failed > 0) {
    console.error(
      `${tag} batch rejected ${failed} of ${entries.length} document(s): ` +
        [...batchRejectionCounts]
          .map(([message, count]) => `${count}× "${message}"`)
          .join("; "),
    );
    for (const [message, count] of batchRejectionCounts) {
      tallyRejection(rejectionCounts, message, count);
    }
  }
  return { imported, failed };
}
