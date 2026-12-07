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
 * Deletes every document in the Firestore collections of retired opportunities.
 *
 * Sample commands:
 * nx delete-retired-opportunity-collections staff -c staging --collections=US_XX-fooReferrals,US_XX-barReferrals
 * nx delete-retired-opportunity-collections staff -c staging --collections=US_XX-fooReferrals --apply
 * nx delete-retired-opportunity-collections staff -c production --collections=US_XX-fooReferrals --apply
 *
 * Without --apply it reports each collection's document count, and deletes nothing.
 *
 * It authenticates with your application default credentials, so run
 * `gcloud auth application-default login` and get a JIT grant with
 * roles/datastore.user on the target project first.
 *************************************************** */

import { Firestore } from "@google-cloud/firestore";
import inquirer from "inquirer";

import { FIRESTORE_GENERAL_COLLECTION_MAP } from "~firestore-config";

import { deleteCollection } from "./firestoreUtils";

const env = process.env.NX_TASK_TARGET_CONFIGURATION;

const PROJECT_IDS: Record<string, string> = {
  staging: "recidiviz-dashboard-staging",
  production: "recidiviz-dashboard-production",
};

/** Returns the value of --name=value from the command line, if present. */
function getArg(name: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  return arg?.slice(name.length + 3);
}

const apply = process.argv.includes("--apply");
const collections = (getArg("collections") ?? "")
  .split(",")
  .map((c) => c.trim())
  .filter(Boolean);

if (!env || !PROJECT_IDS[env]) {
  throw new Error("Run with -c staging or -c production");
}
if (collections.length === 0) {
  throw new Error("Pass the collections to delete with --collections=a,b");
}

// These hold data that outlives any single opportunity, such as staff edits and snoozes.
const protectedCollections = new Set<string>(
  Object.values(FIRESTORE_GENERAL_COLLECTION_MAP),
);
const refused = collections.filter((c) => protectedCollections.has(c));
if (refused.length > 0) {
  throw new Error(
    `Refusing to delete shared collections: ${refused.join(", ")}`,
  );
}

const projectId = PROJECT_IDS[env];
const db = new Firestore({ projectId });

/** Returns the number of documents in the collection. */
async function countDocuments(collection: string): Promise<number> {
  // @ts-expect-error multiple installed versions of the Firestore types hide count()
  return (await db.collection(collection).count().get()).data().count;
}

const counts = new Map<string, number>();
for (const collection of collections) {
  // eslint-disable-next-line no-await-in-loop
  counts.set(collection, await countDocuments(collection));
}

console.log(`Document counts in ${projectId}:`);
counts.forEach((count, collection) => console.log(`  ${collection}: ${count}`));

const nonEmpty = collections.filter((c) => (counts.get(c) ?? 0) > 0);
if (!apply) {
  console.log("Dry run. Pass --apply to delete these documents.");
} else if (nonEmpty.length === 0) {
  console.log("Nothing to delete.");
} else {
  const { shouldContinue } = await inquirer.prompt({
    type: "confirm",
    name: "shouldContinue",
    message: `Delete every document in ${nonEmpty.length} collections in ${projectId}?`,
    default: false,
  });

  if (shouldContinue) {
    for (const collection of nonEmpty) {
      // eslint-disable-next-line no-await-in-loop
      await deleteCollection(db, collection, 500);
      // eslint-disable-next-line no-await-in-loop
      const remaining = await countDocuments(collection);
      console.log(`Done ${collection}: ${remaining} documents remain`);
    }
  }
}
