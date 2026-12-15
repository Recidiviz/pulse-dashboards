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

/* eslint-disable no-console -- a report script; its output IS the result */

/** **************************************************
 * Moves US_TX ARS/ERS V2 clients submitted for review before a cutoff date out
 * of the Submitted for Review tab, so they show as Eligible Now again.
 *
 * Sample commands:
 * nx release-tx-ars-ers-submissions staff -c staging --submitted-before=2026-01-01
 * nx release-tx-ars-ers-submissions staff -c staging --submitted-before=2026-01-01 --apply
 * nx release-tx-ars-ers-submissions staff -c production --restore=<audit file> --apply
 *
 * Without --apply it reports counts and writes nothing. With --apply it first
 * saves an audit file, which --restore reads to undo the release.
 *
 * It authenticates with your application default credentials, so run
 * `gcloud auth application-default login` and get a JIT grant with
 * roles/datastore.user on the target project first.
 *************************************************** */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  BulkWriter,
  BulkWriterError,
  DocumentSnapshot,
  FieldValue,
  Firestore,
  GrpcStatus,
  QueryDocumentSnapshot,
  Timestamp,
} from "@google-cloud/firestore";
import inquirer from "inquirer";

import { FIRESTORE_GENERAL_COLLECTION_MAP } from "~firestore-config";

import {
  markLatestActionStale,
  monthKey,
  OfficerAction,
  opportunityTypeForDocId,
  OpportunityUpdate,
  parseUpdateDocId,
  referralDocId,
  ReferralRecord,
  releasedUpdate,
  tabPlacement,
  TX_ARS_ERS_V2_OPPORTUNITIES,
  TxArsErsV2OpportunityType,
  unmarkLatestActionStale,
  updateFingerprint,
} from "./txArsErsSubmissionRelease";

const env = process.env.NX_TASK_TARGET_CONFIGURATION;

const PROJECT_IDS: Record<string, string> = {
  staging: "recidiviz-dashboard-staging",
  production: "recidiviz-dashboard-production",
};

// getAll accepts at most a few hundred references per call.
const READ_CHUNK_SIZE = 300;

/** Returns the value of --name=value from the command line, if present. */
function getArg(name: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  return arg?.slice(name.length + 3);
}

const apply = process.argv.includes("--apply");
const restoreFile = getArg("restore");
const submittedBefore = getArg("submitted-before");
const auditDir = getArg("audit-dir") ?? join(homedir(), "tx-ars-ers-release");

if (!env || !PROJECT_IDS[env]) {
  throw new Error("Run with -c staging or -c production");
}
if (!restoreFile && !/^\d{4}-\d{2}-\d{2}$/.test(submittedBefore ?? "")) {
  throw new Error(
    "Pass the cutoff as --submitted-before=YYYY-MM-DD, or --restore=<audit file>",
  );
}

const projectId = PROJECT_IDS[env];
const db = new Firestore({ projectId });

type SerializedTimestamp = { seconds: number; nanoseconds: number };

type AuditEntry = {
  path: string;
  opportunityType: TxArsErsV2OpportunityType;
  submittedDate: string;
  releasedFingerprint: string;
  previousCurrentReviewerId?: string;
  previousSubmitted?: Record<string, unknown> & { date?: SerializedTimestamp };
  written?: boolean;
};

type AuditFile = {
  projectId: string;
  submittedBefore: string;
  createdAt: string;
  entries: AuditEntry[];
};

function serializeSubmitted(
  submitted: OpportunityUpdate["submitted"],
): AuditEntry["previousSubmitted"] {
  if (!submitted) return undefined;
  const { date, ...rest } = submitted;
  return date instanceof Timestamp
    ? {
        ...rest,
        date: { seconds: date.seconds, nanoseconds: date.nanoseconds },
      }
    : rest;
}

function deserializeSubmitted(
  submitted: NonNullable<AuditEntry["previousSubmitted"]>,
): Record<string, unknown> {
  const { date, ...rest } = submitted;
  return date
    ? { ...rest, date: new Timestamp(date.seconds, date.nanoseconds) }
    : rest;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/** Returns each opportunity's referral records, keyed by referral document id. */
async function readReferrals(
  idsByType: Map<TxArsErsV2OpportunityType, string[]>,
): Promise<Map<TxArsErsV2OpportunityType, Map<string, ReferralRecord>>> {
  const referrals = new Map<
    TxArsErsV2OpportunityType,
    Map<string, ReferralRecord>
  >();
  for (const { type, referralCollection } of TX_ARS_ERS_V2_OPPORTUNITIES) {
    const byId = new Map<string, ReferralRecord>();
    for (const ids of chunk(idsByType.get(type) ?? [], READ_CHUNK_SIZE)) {
      // eslint-disable-next-line no-await-in-loop
      const snapshots = await db.getAll(
        ...ids.map((id) => db.collection(referralCollection).doc(id)),
      );
      snapshots.forEach((snapshot) => {
        if (snapshot.exists)
          byId.set(snapshot.id, snapshot.data() as ReferralRecord);
      });
    }
    referrals.set(type, byId);
  }
  return referrals;
}

type Target = {
  doc: QueryDocumentSnapshot;
  opportunityType: TxArsErsV2OpportunityType;
  submittedDate: Date;
};

type Tally = {
  inTab: number;
  toRelease: number;
  undated: number;
  laterByMonth: Map<string, number>;
};

function printTally(tallies: Map<string, Tally>): void {
  for (const [type, tally] of tallies) {
    console.log(`\n${type}`);
    console.log(`  in Submitted for Review : ${tally.inTab}`);
    console.log(`  submitted before cutoff : ${tally.toRelease}`);
    console.log(`  no submission date      : ${tally.undated} (left alone)`);
    console.log("  still in the tab, by month submitted:");
    [...tally.laterByMonth]
      .sort()
      .forEach(([month, count]) => console.log(`    ${month}  ${count}`));
  }
}

/**
 * Applies each write only if its document is unchanged since it was read, and
 * returns the paths that were written.
 */
async function writeAll(
  writes: { doc: DocumentSnapshot; data: Record<string, unknown> }[],
): Promise<Set<string>> {
  const written = new Set<string>();
  let changed = 0;
  const otherErrors = new Map<string, number>();
  // The default error handler retries throttling and never retries a failed precondition.
  const writer: BulkWriter = db.bulkWriter();

  writes.forEach(({ doc, data }) => {
    writer
      .update(doc.ref, data, { lastUpdateTime: doc.updateTime })
      .then(() => written.add(doc.ref.path))
      .catch((error: BulkWriterError) => {
        if (error.code === GrpcStatus.FAILED_PRECONDITION) {
          changed += 1;
          return;
        }
        const code = GrpcStatus[error.code] ?? String(error.code);
        otherErrors.set(code, (otherErrors.get(code) ?? 0) + 1);
      });
  });
  await writer.close();

  if (changed > 0) {
    console.log(`${changed} documents changed since they were read; skipped.`);
  }
  otherErrors.forEach((count, code) =>
    console.log(
      `${count} writes failed with ${code}. Check your access, then rerun.`,
    ),
  );
  return written;
}

async function release(cutoffDate: string): Promise<void> {
  // Midnight UTC, so a submission late on the evening before in Texas falls in the next batch.
  const cutoff = new Date(`${cutoffDate}T00:00:00Z`);
  console.log(
    `${apply ? "APPLYING" : "DRY RUN"}: releasing submissions before ${cutoffDate} in ${projectId}`,
  );

  const snapshot = await db
    .collectionGroup(FIRESTORE_GENERAL_COLLECTION_MAP.clientOpportunityUpdates)
    .where("stateCode", "==", "US_TX")
    .get();
  const updateDocs = snapshot.docs.filter((doc) =>
    opportunityTypeForDocId(doc.id),
  );
  const keyed = updateDocs.flatMap((doc) => {
    const parsed = parseUpdateDocId(doc.id);
    const recordId = doc.ref.parent.parent?.id;
    return parsed && recordId
      ? [
          {
            doc,
            type: parsed.type,
            referralId: referralDocId(recordId, parsed.opportunityId),
          },
        ]
      : [];
  });
  const idsByType = new Map<TxArsErsV2OpportunityType, string[]>();
  keyed.forEach(({ type, referralId }) =>
    idsByType.set(type, [...(idsByType.get(type) ?? []), referralId]),
  );
  const referrals = await readReferrals(idsByType);

  const tallies = new Map<string, Tally>();
  const targets: Target[] = [];
  let noReferral = 0;

  for (const { doc, type: opportunityType, referralId } of keyed) {
    const referral = referrals.get(opportunityType)?.get(referralId);
    if (!referral) {
      noReferral += 1;
      continue;
    }

    const placement = tabPlacement(doc.data() as OpportunityUpdate, referral);
    if (!placement.inSubmittedTab) continue;

    const tally = tallies.get(opportunityType) ?? {
      inTab: 0,
      toRelease: 0,
      undated: 0,
      laterByMonth: new Map(),
    };
    tallies.set(opportunityType, tally);
    tally.inTab += 1;

    const { submittedDate } = placement;
    if (!submittedDate) {
      tally.undated += 1;
    } else if (submittedDate < cutoff) {
      tally.toRelease += 1;
      targets.push({ doc, opportunityType, submittedDate });
    } else {
      const month = monthKey(submittedDate);
      tally.laterByMonth.set(month, (tally.laterByMonth.get(month) ?? 0) + 1);
    }
  }

  printTally(tallies);
  const people = new Set(targets.map((t) => t.doc.ref.parent.parent?.id));
  console.log(`\nUpdate documents read   : ${updateDocs.length}`);
  console.log(
    `Skipped, keyed by type only (the app no longer reads these): ${updateDocs.length - keyed.length}`,
  );
  console.log(`Skipped, no current referral: ${noReferral}`);
  console.log(
    `To release              : ${targets.length} opportunities, ${people.size} people`,
  );

  if (targets.length === 0) return console.log("Nothing to release.");
  if (!apply) return console.log("Dry run. Pass --apply to write.");

  const { shouldContinue } = await inquirer.prompt({
    type: "confirm",
    name: "shouldContinue",
    message: `Release ${targets.length} opportunities in ${projectId}?`,
    default: false,
  });
  if (!shouldContinue) return console.log("Aborted. Nothing was written.");

  const audit: AuditFile = {
    projectId,
    submittedBefore: cutoffDate,
    createdAt: new Date().toISOString(),
    entries: targets.map(({ doc, opportunityType, submittedDate }) => {
      const update = doc.data() as OpportunityUpdate;
      return {
        path: doc.ref.path,
        opportunityType,
        submittedDate: submittedDate.toISOString(),
        releasedFingerprint: updateFingerprint(releasedUpdate(doc.data())),
        previousCurrentReviewerId: update.currentReviewerId,
        previousSubmitted: serializeSubmitted(update.submitted),
      };
    }),
  };
  // Holds record ids and officer emails, so it is kept outside the repo.
  mkdirSync(auditDir, { recursive: true });
  const auditPath = join(
    auditDir,
    `${env}-before-${cutoffDate}-${audit.createdAt.replace(/[:.]/g, "-")}.json`,
  );
  writeFileSync(auditPath, JSON.stringify(audit, null, 2));
  console.log(`Saved audit file to ${auditPath}`);

  const written = await writeAll(
    targets.map(({ doc }) => ({
      doc,
      data: {
        actionHistory: markLatestActionStale(
          (doc.data() as OpportunityUpdate).actionHistory ?? [],
        ),
        currentReviewerId: FieldValue.delete(),
        submitted: FieldValue.delete(),
      },
    })),
  );

  audit.entries.forEach((entry) => {
    entry.written = written.has(entry.path);
  });
  writeFileSync(auditPath, JSON.stringify(audit, null, 2));
  console.log(
    `Released ${written.size} of ${targets.length}. Rerun to pick up any that changed mid run.`,
  );
}

async function restore(file: string): Promise<void> {
  const audit = JSON.parse(readFileSync(file, "utf8")) as AuditFile;
  if (audit.projectId !== projectId) {
    throw new Error(
      `Audit file is for ${audit.projectId}, not ${projectId}. Run with the matching -c.`,
    );
  }
  console.log(
    `${apply ? "APPLYING" : "DRY RUN"}: restoring the ${audit.submittedBefore} release from ${audit.createdAt} in ${projectId}`,
  );

  const entries = audit.entries.filter((entry) => entry.written !== false);
  const restorable: { doc: DocumentSnapshot; entry: AuditEntry }[] = [];
  for (const ids of chunk(entries, READ_CHUNK_SIZE)) {
    // eslint-disable-next-line no-await-in-loop
    const snapshots = await db.getAll(...ids.map((e) => db.doc(e.path)));
    snapshots.forEach((doc, i) => {
      const entry = ids[i];
      const data = doc.data();
      // Skip documents changed since the release by anything but a view, such as a snooze.
      if (data && updateFingerprint(data) === entry.releasedFingerprint) {
        restorable.push({ doc, entry });
      }
    });
  }

  console.log(`In audit file: ${audit.entries.length}`);
  console.log(`Restorable   : ${restorable.length}`);
  console.log(
    `Skipped      : ${entries.length - restorable.length} acted on since the release`,
  );
  if (restorable.length === 0) return console.log("Nothing to restore.");
  if (!apply) return console.log("Dry run. Pass --apply to write.");

  const { shouldContinue } = await inquirer.prompt({
    type: "confirm",
    name: "shouldContinue",
    message: `Restore ${restorable.length} opportunities in ${projectId}?`,
    default: false,
  });
  if (!shouldContinue) return console.log("Aborted. Nothing was written.");

  const written = await writeAll(
    restorable.map(({ doc, entry }) => ({
      doc,
      data: {
        actionHistory: unmarkLatestActionStale(
          (doc.data()?.["actionHistory"] ?? []) as OfficerAction[],
        ),
        ...(entry.previousCurrentReviewerId && {
          currentReviewerId: entry.previousCurrentReviewerId,
        }),
        ...(entry.previousSubmitted && {
          submitted: deserializeSubmitted(entry.previousSubmitted),
        }),
      },
    })),
  );
  console.log(`Restored ${written.size} of ${restorable.length}.`);
}

(restoreFile ? restore(restoreFile) : release(submittedBefore ?? "")).catch(
  (error) => {
    console.log(error);
    process.exitCode = 1;
  },
);
