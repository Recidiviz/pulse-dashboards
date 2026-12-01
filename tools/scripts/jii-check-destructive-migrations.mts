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

// Warns about new JII migrations that could break the server still running during a deploy,
// since the default deploy script runs migrations before the new server is live. Run in CI on PRs,
// where it posts one PR comment (kept up to date as the PR changes) and prints what it
// found for the job log and local runs.
//
// Usage: yarn tsx tools/scripts/jii-check-destructive-migrations.mts <base-ref>

import { readFile } from "node:fs/promises";
import { argv, env } from "node:process";

import { Octokit } from "@octokit/rest";
import { $ } from "zx";

import {
  buildPrComment,
  chooseCommentAction,
  COMMENT_MARKER,
  type DestructiveMigration,
  findDestructiveStatements,
} from "./jii-destructive-migration-helpers.mts";

const MIGRATIONS_DIR = "libs/@jii/prisma/prisma/migrations";

/** Returns the migration files added since baseRef, so existing migrations aren't re-checked. */
async function findAddedMigrationFiles(baseRef: string): Promise<string[]> {
  // Ask git which files in the migrations folder are new compared to baseRef (the branch the PR
  // merges into). --diff-filter=A keeps only added files, and --name-only prints just their paths.
  // For example, a PR that adds one migration prints:
  //   libs/@jii/prisma/prisma/migrations/20261120120000_remove_old_flag/migration.sql
  const diff =
    await $`git diff --diff-filter=A --name-only ${baseRef} HEAD -- ${MIGRATIONS_DIR}`.quiet();
  return diff.stdout
    .split("\n")
    .filter((path) => path.endsWith("migration.sql"));
}

/** Keeps this script's single PR comment in sync with what was found. */
async function syncPrComment(
  destructiveMigrations: DestructiveMigration[],
  {
    token,
    repository,
    prNumber,
  }: { token: string; repository: string; prNumber: number },
): Promise<void> {
  const octokit = new Octokit({ auth: token });
  const [owner, repo] = repository.split("/");

  const comments = await octokit.paginate(octokit.rest.issues.listComments, {
    owner,
    repo,
    issue_number: prNumber,
  });
  const existingComment = comments.find((comment) =>
    comment.body?.includes(COMMENT_MARKER),
  );

  const body = buildPrComment(destructiveMigrations);
  const action = chooseCommentAction(
    existingComment?.body,
    body,
    destructiveMigrations.length > 0,
  );

  if (action === "repost" && existingComment) {
    await octokit.rest.issues.deleteComment({
      owner,
      repo,
      comment_id: existingComment.id,
    });
  }
  if (action === "post" || action === "repost") {
    await octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: prNumber,
      body,
    });
  }
  if (action === "update" && existingComment) {
    await octokit.rest.issues.updateComment({
      owner,
      repo,
      comment_id: existingComment.id,
      body,
    });
  }
}

async function main(baseRef: string): Promise<void> {
  const addedMigrationFiles = await findAddedMigrationFiles(baseRef);

  const migrations = await Promise.all(
    addedMigrationFiles.map(async (file) => ({
      file,
      sql: await readFile(file, "utf8"),
    })),
  );

  const destructiveMigrations = migrations.flatMap(({ file, sql }) =>
    findDestructiveStatements(sql).map((statement) => ({ ...statement, file })),
  );

  for (const { file, lineNumber, description } of destructiveMigrations) {
    console.log(`${file}:${lineNumber}: ${description}`);
  }

  const token = env["GITHUB_TOKEN"];
  const repository = env["GITHUB_REPOSITORY"];
  const prNumber = Number(env["PR_NUMBER"]);
  if (!token || !repository || !prNumber) return;

  try {
    await syncPrComment(destructiveMigrations, {
      token,
      repository,
      prNumber,
    });
  } catch (error) {
    console.log(`Couldn't post the destructive migrations comment: ${error}`);
  }
}

const baseRef = argv[2];
if (!baseRef) {
  console.error("Usage: jii-check-destructive-migrations.mts <base-ref>");
  process.exit(1);
}
await main(baseRef);
