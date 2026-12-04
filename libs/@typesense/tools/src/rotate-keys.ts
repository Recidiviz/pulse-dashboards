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

// Rotates the Typesense search, inspect, write, and function keys for one
// cluster. The procedure is in "Rotating the Typesense API keys" in
// libs/@typesense/client/README.md.
//
// Usage:
//   nx rotate-keys '@typesense/tools' -c staging
//   nx rotate-keys '@typesense/tools' -c staging -- --key=search,write
//   nx rotate-keys '@typesense/tools' -c staging -- --revoke-old     (emergency)
//   nx rotate-keys '@typesense/tools' -c staging -- --revoke=12,13
//   nx rotate-keys '@typesense/tools' -c staging -- --list
//
// The script never prints a key value or puts one in argv. It reads values with
// sops -d --extract and writes them through sops edit.

import { execFileSync } from "node:child_process";
import * as path from "node:path";
import * as readline from "node:readline";

import { Command } from "@commander-js/extra-typings";
import type { Client as TypesenseClient } from "typesense";

import {
  BROWSER_SEARCHABLE_COLLECTIONS,
  createTypesenseClient,
} from "~@typesense/client";

import { parseBooleanFlag } from "./cli";

type Env = "staging" | "production";
type KeyRole = "search" | "inspect" | "write" | "function";

const ALL_ROLES: KeyRole[] = ["search", "inspect", "write", "function"];

const HOSTS: Record<Env, string> = {
  staging: "https://typesense-staging.recidiviz.org",
  production: "https://typesense.recidiviz.org",
};

// The YAML key that holds each role's value in the SOPS files. The write and
// function keys have the same scope but stay separate, so that revoking the
// key engineers hold does not stop indexing.
const KEY_NAMES: Record<KeyRole, string> = {
  search: "TYPESENSE_API_SEARCH_KEY",
  inspect: "TYPESENSE_API_INSPECT_KEY",
  write: "TYPESENSE_API_WRITE_KEY",
  // The secrets component makes a Secret Manager secret with this id, which
  // typesense-sync and typesense-backfill read.
  function: "typesense-write-api-key",
};

type CandidateFile = {
  file: string;
  parent: string[];
  // False for a file that has no TYPESENSE_HOST and names its cluster in the
  // file name instead.
  checkHost?: boolean;
};

const SECRETS_FILE = (env: Env): CandidateFile => ({
  file: `libs/atmos/components/terraform/secrets/sops/recidiviz-dashboard-${env}.enc.yaml`,
  parent: [],
  checkHost: false,
});

const ADMIN_KEY_FILE = (env: Env) =>
  `libs/atmos/components/terraform/apps/typesense/secrets/recidiviz-dashboard-${env}.enc.yaml`;

// SOPS files that can hold a rotated key, grouped by cluster so that a staging
// run never needs the production KMS keys. A copy missing from this list keeps
// the old value and gets a 401 once the old key is revoked.
const CANDIDATE_FILES: Record<Env, CandidateFile[]> = {
  staging: [
    SECRETS_FILE("staging"),
    { file: "libs/@typesense/tools/env.staging.enc.yaml", parent: [] },
    { file: "libs/@typesense/client/env.staging.enc.yaml", parent: [] },
    {
      file: "libs/@typesense/client/env.staging.contractor.enc.yaml",
      parent: [],
    },
    { file: "apps/staff-server/env.development.enc.yaml", parent: [] },
    {
      file: "apps/staff-server/env.development.contractor.enc.yaml",
      parent: [],
    },
    {
      file: "apps/staff-server/gae-staging.enc.yaml",
      parent: ["env_variables"],
    },
    {
      file: "apps/staff-server/gae-staging-demo.enc.yaml",
      parent: ["env_variables"],
    },
  ],
  production: [
    SECRETS_FILE("production"),
    { file: "libs/@typesense/tools/env.production.enc.yaml", parent: [] },
    { file: "libs/@typesense/client/env.production.enc.yaml", parent: [] },
    {
      file: "apps/staff-server/gae-production.enc.yaml",
      parent: ["env_variables"],
    },
  ],
};

type ClusterKey = {
  id: number;
  description?: string;
  actions: string[];
  collections: string[];
  value_prefix?: string;
};

type RolePlan = {
  role: KeyRole;
  files: CandidateFile[];
  // The number of distinct values across files. More old keys than values
  // means a value_prefix also matched an unrelated key.
  valueCount: number;
  oldKeys: ClusterKey[];
  actions: string[];
  collections: string[];
};

const workspaceRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  encoding: "utf8",
}).trim();

function sopsPath(keys: string[]): string {
  return keys.map((key) => `["${key}"]`).join("");
}

// Returns the value at keys, or null when the file lacks it. Errors carry only
// stderr, never the decrypted stdout.
function sopsRead(file: string, keys: string[]): string | null {
  try {
    return execFileSync(
      "sops",
      ["-d", "--extract", sopsPath(keys), path.join(workspaceRoot, file)],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  } catch (err) {
    const stderr = String((err as { stderr?: unknown }).stderr ?? "");
    if (/not found/i.test(stderr)) {
      return null;
    }
    throw new Error(`sops could not read ${file}: ${stderr.trim()}`);
  }
}

const SOPS_SET_EDITOR = path.join(
  workspaceRoot,
  "libs/@typesense/tools/src/sops-set-editor.mjs",
);

// sops edit keeps the file's recipients, and the editor reads the value from
// the environment.
function sopsWrite(file: string, keys: string[], value: string): void {
  try {
    execFileSync("sops", ["edit", path.join(workspaceRoot, file)], {
      env: {
        ...process.env,
        EDITOR: `node ${SOPS_SET_EDITOR}`,
        SOPS_SET_PATH: JSON.stringify(keys),
        SOPS_SET_VALUE: value,
      },
      stdio: ["ignore", "ignore", "pipe"],
    });
  } catch (err) {
    const stderr = String((err as { stderr?: unknown }).stderr ?? "");
    throw new Error(`sops could not write ${file}: ${stderr.trim()}`);
  }
}

function hostnameOf(value: string): string {
  return new URL(value.includes("://") ? value : `https://${value}`).hostname;
}

async function promptForConfirmation(prompt: string): Promise<string | null> {
  if (!process.stdin.isTTY) return null;
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return await new Promise<string>((resolve) => {
      rl.question(prompt, (answer) => resolve(answer.trim()));
    });
  } finally {
    rl.close();
  }
}

async function confirmOrExit(skipPrompts: boolean): Promise<void> {
  if (skipPrompts) return;
  const answer = await promptForConfirmation(
    "Type 'yes' to continue, anything else to abort: ",
  );
  if (answer === null) {
    console.error(
      "stdin is not a TTY. Re-run with --skip-prompts if you intend to continue.",
    );
    process.exit(1);
  }
  if (answer.toLowerCase() !== "yes") {
    console.info("Aborted. Nothing was changed.");
    process.exit(0);
  }
}

function httpStatus(err: unknown): number | undefined {
  return (err as { httpStatus?: number })?.httpStatus;
}

// Returns the cluster's SOPS files that hold the role's key, the number of
// distinct values in them, and the cluster keys that match those values. The
// match uses the 4-character value_prefix, so it can catch an unrelated key.
function findLiveKeys(
  role: KeyRole,
  env: Env,
  clusterKeys: ClusterKey[],
): { files: RolePlan["files"]; valueCount: number; liveKeys: ClusterKey[] } {
  const targetHost = hostnameOf(HOSTS[env]);
  const files: RolePlan["files"] = [];
  const currentValues = new Set<string>();

  for (const candidate of CANDIDATE_FILES[env]) {
    if (candidate.checkHost !== false) {
      const host = sopsRead(candidate.file, [
        ...candidate.parent,
        "TYPESENSE_HOST",
      ]);
      if (!host) continue;
      if (hostnameOf(host) !== targetHost) {
        console.warn(
          `⚠️  Skipped ${candidate.file}: its TYPESENSE_HOST is not ${targetHost}.`,
        );
        continue;
      }
    }
    const value = sopsRead(candidate.file, [
      ...candidate.parent,
      KEY_NAMES[role],
    ]);
    if (!value) continue;
    files.push(candidate);
    currentValues.add(value);
  }

  const prefixes = new Set(
    [...currentValues].map((value) => value.slice(0, 4)),
  );
  const liveKeys = clusterKeys.filter(
    (key) => key.value_prefix && prefixes.has(key.value_prefix),
  );
  return { files, valueCount: currentValues.size, liveKeys };
}

function planRole(
  role: KeyRole,
  env: Env,
  clusterKeys: ClusterKey[],
): RolePlan {
  const {
    files,
    valueCount,
    liveKeys: oldKeys,
  } = findLiveKeys(role, env, clusterKeys);

  if (valueCount > 1) {
    console.warn(
      `⚠️  ${KEY_NAMES[role]} has ${valueCount} different values across the ${env} files. The rotation replaces all of them.`,
    );
  }

  if (role === "search") {
    // Typesense enforces a scoped key's filter only under a
    // documents:search-only parent.
    return {
      role,
      files,
      valueCount,
      oldKeys,
      actions: ["documents:search"],
      collections: [...BROWSER_SEARCHABLE_COLLECTIONS],
    };
  }

  // Files that drifted can match more than one old key. The new key copies
  // their scope, so they must agree.
  const scopes = new Set(
    oldKeys.map((key) =>
      JSON.stringify([[...key.actions].sort(), [...key.collections].sort()]),
    ),
  );
  if (oldKeys.length === 0 || scopes.size !== 1) {
    throw new Error(
      `Found ${oldKeys.length} cluster key(s) with ${scopes.size} different scope(s) for the current ${KEY_NAMES[role]}. This key copies its scope from the old key, so at least one must match and all must agree.`,
    );
  }
  return {
    role,
    files,
    valueCount,
    oldKeys,
    actions: oldKeys[0].actions,
    collections: oldKeys[0].collections,
  };
}

// A new key can reach a follower node before Raft replicates it there, and
// that node answers 401 until it does.
const REPLICATION_RETRIES = 10;
const REPLICATION_RETRY_MS = 1000;

async function retryWhileUnauthorized<T>(
  request: () => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop -- retries are sequential
      return await request();
    } catch (err) {
      if (httpStatus(err) !== 401 || attempt >= REPLICATION_RETRIES) throw err;
      // eslint-disable-next-line no-await-in-loop -- retries are sequential
      await new Promise((resolve) => {
        setTimeout(resolve, REPLICATION_RETRY_MS);
      });
    }
  }
}

// Checks that a new search key can search but cannot list collections. Other
// keys make one read-only collection request that their scope allows: a
// listing when they cover every collection, otherwise a read of one collection
// they cover.
async function verifyNewKey(
  plan: RolePlan,
  env: Env,
  value: string,
): Promise<void> {
  const client = createTypesenseClient({ host: HOSTS[env], apiKey: value });
  const allows = (...actions: string[]) =>
    plan.actions.some((action) =>
      ["*", "collections:*", ...actions].includes(action),
    );

  if (plan.role !== "search") {
    if (plan.collections.includes("*") && allows("collections:list")) {
      await retryWhileUnauthorized(() => client.collections().retrieve());
    } else if (plan.collections.length > 0 && allows("collections:get")) {
      const collection = plan.collections.find((name) => name !== "*");
      if (collection) {
        await retryWhileUnauthorized(() =>
          client.collections(collection).retrieve(),
        );
      }
    }
    return;
  }

  await retryWhileUnauthorized(() =>
    client
      .collections("clients")
      .documents()
      .search({ q: "*", query_by: "stateCode", per_page: 0 }),
  );
  try {
    await client.collections().retrieve();
  } catch (err) {
    const status = httpStatus(err);
    if (status === 401 || status === 403) return;
    throw err;
  }
  throw new Error(
    "The new search key can list collections. It must be search-only.",
  );
}

async function revokeKeys(
  admin: TypesenseClient,
  ids: number[],
  env: Env,
): Promise<void> {
  /* eslint-disable no-await-in-loop -- sequential output is easier to read */
  for (const id of ids) {
    try {
      await admin.keys(id).delete();
      console.info(`Revoked key ${id} on ${env}.`);
    } catch (err) {
      if (httpStatus(err) === 404) {
        console.info(`Key ${id} is not on ${env}. Nothing to revoke.`);
        continue;
      }
      throw err;
    }
  }
  /* eslint-enable no-await-in-loop */
}

async function main(): Promise<void> {
  const options = new Command()
    .name("rotate-keys")
    .description("Rotate the Typesense API keys for one cluster")
    .requiredOption("--env <env>", "staging or production")
    .option(
      "--key <roles>",
      "Keys to rotate, comma-separated: search, inspect, write, function",
      ALL_ROLES.join(","),
    )
    .option(
      "--revoke-old [bool]",
      "Revoke the old keys in the same run (compromised key only)",
      parseBooleanFlag,
      false,
    )
    .option("--revoke <ids>", "Revoke these cluster key ids, comma-separated")
    .option(
      "--list [bool]",
      "List the cluster's keys (id, description, scope) and exit",
      parseBooleanFlag,
      false,
    )
    .option(
      "--skip-prompts [bool]",
      "Skip the confirmation prompt (automation only)",
      parseBooleanFlag,
      false,
    )
    .parse()
    .opts();

  const env = options.env as Env;
  if (!(env in HOSTS)) {
    console.error(`--env must be staging or production, not ${options.env}`);
    process.exit(1);
  }
  const roles = options.key.split(",").map((role) => role.trim()) as KeyRole[];
  const unknownRoles = roles.filter((role) => !(role in KEY_NAMES));
  if (unknownRoles.length > 0) {
    console.error(`Unknown --key value(s): ${unknownRoles.join(", ")}`);
    process.exit(1);
  }

  const adminKey = sopsRead(ADMIN_KEY_FILE(env), ["typesense_admin_api_key"]);
  if (!adminKey) {
    console.error(`No typesense_admin_api_key in ${ADMIN_KEY_FILE(env)}`);
    process.exit(1);
  }
  const admin = createTypesenseClient({ host: HOSTS[env], apiKey: adminKey });
  const { keys: clusterKeys } = (await admin.keys().retrieve()) as unknown as {
    keys: ClusterKey[];
  };

  if (options.list) {
    const heldBy = new Map<number, string[]>();
    for (const role of ALL_ROLES) {
      for (const key of findLiveKeys(role, env, clusterKeys).liveKeys) {
        heldBy.set(key.id, [...(heldBy.get(key.id) ?? []), KEY_NAMES[role]]);
      }
    }
    for (const key of clusterKeys) {
      const held = heldBy.get(key.id);
      console.info(
        `${key.id}\t${key.description ?? "(no description)"}\t${key.actions.join(",")} on ${key.collections.join(",")}\t${held ? `in SOPS as ${held.join(", ")}` : "not in a tracked SOPS file"}`,
      );
    }
    return;
  }

  if (options.revoke) {
    const ids = options.revoke.split(",").map((id) => Number(id.trim()));
    // A key that a SOPS file still holds ships with the next deploy.
    const live = new Set(
      ALL_ROLES.flatMap((role) =>
        findLiveKeys(role, env, clusterKeys).liveKeys.map((key) => key.id),
      ),
    );
    const blocked = ids.filter((id) => live.has(id));
    if (blocked.length > 0) {
      console.error(
        `Refusing to revoke ${blocked.join(", ")}: a SOPS file for ${env} still holds that key.`,
      );
      process.exit(1);
    }
    console.warn(`\nThis revokes key(s) ${ids.join(", ")} on ${HOSTS[env]}.`);
    console.warn(
      "Redeploy staff-server with the new keys before you continue.\n",
    );
    await confirmOrExit(options.skipPrompts);
    await revokeKeys(admin, ids, env);
    return;
  }

  const plans = roles.map((role) => planRole(role, env, clusterKeys));

  console.info(`\nRotation plan for ${HOSTS[env]}:`);
  for (const plan of plans) {
    console.info(`\n  ${KEY_NAMES[plan.role]}`);
    console.info(
      `    scope: ${plan.actions.join(", ")} on ${plan.collections.join(", ")}`,
    );
    console.info(
      `    old key id(s): ${plan.oldKeys.map((key) => key.id).join(", ") || "none found"}`,
    );
    for (const { file } of plan.files) console.info(`    writes: ${file}`);
    if (plan.files.length === 0) {
      console.error(
        `    No SOPS file for ${env} holds ${KEY_NAMES[plan.role]}.`,
      );
      process.exit(1);
    }
    if (options.revokeOld && plan.oldKeys.length > plan.valueCount) {
      console.error(
        `    --revoke-old found more old keys than values, so a prefix matched an unrelated key. Revoke by id with --revoke instead.`,
      );
      process.exit(1);
    }
  }
  if (options.revokeOld) {
    console.warn(
      "\n⚠️  --revoke-old: each consumer of an old key fails until it gets the new key (staff-server deploy, or Secret Manager apply and function restart).",
    );
  }
  console.info("");
  await confirmOrExit(options.skipPrompts);

  const date = new Date().toISOString().slice(0, 10);
  const oldIds: number[] = [];

  /* eslint-disable no-await-in-loop -- one key at a time, so a failure stops the run */
  try {
    for (const plan of plans) {
      const created = await admin.keys().create({
        description: `${KEY_NAMES[plan.role]} (${env}), rotated ${date}`,
        actions: plan.actions,
        collections: plan.collections,
      });
      const newValue = created.value as string;

      try {
        await verifyNewKey(plan, env, newValue);
      } catch (err) {
        await admin.keys(created.id).delete();
        throw new Error(
          `The new ${KEY_NAMES[plan.role]} failed verification, so it was revoked and no file changed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      const written: string[] = [];
      try {
        for (const { file, parent } of plan.files) {
          sopsWrite(file, [...parent, KEY_NAMES[plan.role]], newValue);
          written.push(file);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (written.length === 0) {
          await admin.keys(created.id).delete();
          throw new Error(
            `${message}\nNo file holds the new ${KEY_NAMES[plan.role]}, so key ${created.id} was revoked.`,
          );
        }
        // Revoking the key now would break the files that already hold it.
        throw new Error(
          `${message}\nNew key ${created.id} is live and is in: ${written.join(", ")}. Copy it into the remaining files before you revoke the old key.`,
        );
      }
      console.info(
        `${KEY_NAMES[plan.role]}: new key ${created.id} verified and written to ${plan.files.length} file(s).`,
      );
      // A key that two roles shared appears in both plans.
      for (const { id } of plan.oldKeys) {
        if (!oldIds.includes(id)) oldIds.push(id);
      }
    }
  } catch (err) {
    // The keys that rotated before the failure are already in the SOPS files.
    if (oldIds.length > 0) {
      console.error(
        `\nThe keys before the failure did rotate. After you commit and redeploy, revoke their old keys: nx rotate-keys '@typesense/tools' -c ${env} -- --revoke=${oldIds.join(",")}\n`,
      );
    }
    throw err;
  }
  /* eslint-enable no-await-in-loop */

  if (options.revokeOld) {
    await revokeKeys(admin, oldIds, env);
  }

  const rotated = new Set(plans.map((plan) => plan.role));
  const steps = ["Commit the changed SOPS files."];
  if (rotated.has("search") || rotated.has("inspect")) {
    steps.push("Redeploy staff-server for this environment.");
  }
  if (rotated.has("function")) {
    steps.push(
      "Apply the apps/typesense-api-key stack entry, which adds a new Secret Manager version.",
      "Restart typesense-sync and typesense-backfill, so that new instances read the latest secret version.",
    );
  }
  if (!options.revokeOld && oldIds.length > 0) {
    steps.push(
      `Revoke the old keys: nx rotate-keys '@typesense/tools' -c ${env} -- --revoke=${oldIds.join(",")}`,
    );
  }
  console.info("\nNext steps:");
  steps.forEach((step, index) => console.info(`  ${index + 1}. ${step}`));
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
