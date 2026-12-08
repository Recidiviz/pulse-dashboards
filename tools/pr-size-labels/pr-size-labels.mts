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

// Labels a pull request with its size and the number of modules it touches,
// mirroring recidiviz-data's recidiviz/tools/github/pr_size_labels.py with file
// rules adapted to this monorepo.
//
// For example, a PR that changes these files:
//
//   apps/staff/src/core/Header.tsx                    +6 -2
//   apps/staff/src/core/Header.test.tsx               +10 -0
//   apps/staff/tools/fixtures/opportunities/US_XX.ts  +300 -0
//   yarn.lock                                         +120 -40
//
// ...gets a size of 13 (8 code lines plus half of 10 test lines; the fixture
// and lockfile add nothing) and touches 1 module, apps/staff, so it is labeled
// "Size: S" and "Modules: 1".
//
// Run by .github/workflows/pr-size-labels.yml with Node's built-in TypeScript
// support, so it imports nothing outside Node:
//   GITHUB_TOKEN=... node tools/pr-size-labels/pr-size-labels.mts <repo> <pr-number> [--dry-run]

import { pathToFileURL } from "node:url";

export const SIZE_LABEL_PREFIX = "Size: ";
export const MODULES_LABEL_PREFIX = "Modules: ";

// Upper bounds are exclusive; anything at or above the last bound is XL.
const SIZE_BUCKET_UPPER_BOUNDS: ReadonlyArray<[number, string]> = [
  [10, "XS"],
  [50, "S"],
  [250, "M"],
  [1000, "L"],
];
const LARGEST_SIZE_BUCKET = "XL";

// Upper bounds are inclusive; anything above the last bound is 5+.
const MODULES_BUCKET_UPPER_BOUNDS: ReadonlyArray<[number, string]> = [
  [0, "0"],
  [1, "1"],
  [2, "2"],
  [4, "3-4"],
];
const LARGEST_MODULES_BUCKET = "5+";

// Test code is usually quicker to review than the code it tests.
const TEST_LINE_WEIGHT = 0.5;

// The list-files endpoint returns at most this many files for a PR.
const GITHUB_PR_FILES_LIMIT = 3000;

const LOCKFILE_NAMES = new Set([
  "yarn.lock",
  "package-lock.json",
  "pnpm-lock.yaml",
  "uv.lock",
  "poetry.lock",
  "Pipfile.lock",
  "Podfile.lock",
  "Gemfile.lock",
]);
const EXCLUDED_PATH_PREFIXES = ["docs/", "dist/"];
const EXCLUDED_PATH_SUFFIXES = [
  ".ipynb",
  ".csv",
  ".snap",
  ".pbxproj",
  ".vtt",
  ".svg",
  ".png",
  ".jpg",
];
const EXCLUDED_PATH_SEGMENTS = [
  "/__snapshots__/",
  "/generated/",
  "/__generated__/",
  "openapi-types/",
  "/__mocks__/",
  "/mocks/",
];
// Directories .gitattributes marks linguist-generated.
const GENERATED_PATH_PREFIXES = [
  "libs/@meetings/eval/golden-dataset/scripts/",
  "libs/@meetings/eval/golden-dataset/truth/",
  "libs/@meetings/eval/golden-dataset/bias-pairs/",
];
const TEST_FILE_REGEX = /\.(test|spec)\.[cm]?[jt]sx?$/;
const WORKSPACE_DIRS = new Set(["apps", "libs"]);
const REPO_ROOT_MODULE = "(repo root)";

export type PathKind = "code" | "test" | "excluded";

export type PrFile = {
  // The file's path after the change, which for a renamed file is its new path.
  path: string;
  // Lines added plus lines deleted. A file that was only moved changes 0 lines.
  linesChanged: number;
};

export type PrSizeScore = {
  // Code lines changed plus TEST_LINE_WEIGHT times test lines changed, rounded.
  size: number;
  // Sorted, distinct modules the PR touches, such as apps/staff or @jii.
  modules: string[];
};

/** Returns how a changed file at path counts toward size and modules. */
export function classifyPath(path: string): PathKind {
  const fileName = path.slice(path.lastIndexOf("/") + 1);
  if (
    LOCKFILE_NAMES.has(fileName) ||
    EXCLUDED_PATH_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
    EXCLUDED_PATH_SUFFIXES.some((suffix) => path.endsWith(suffix)) ||
    EXCLUDED_PATH_SEGMENTS.some((segment) => path.includes(segment)) ||
    path.toLowerCase().includes("fixture") ||
    GENERATED_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))
  ) {
    return "excluded";
  }
  if (
    TEST_FILE_REGEX.test(path) ||
    path.includes("/__tests__/") ||
    path.includes("/tests/") ||
    fileName.startsWith("test_") ||
    fileName.endsWith("_test.py")
  ) {
    return "test";
  }
  return "code";
}

/**
 * Returns the module a path belongs to: apps/<name> or libs/<name>, a scoped
 * product such as @jii (one module across apps/ and libs/), or the top-level
 * directory for paths outside apps/ and libs/.
 */
export function moduleForPath(path: string): string {
  const parts = path.split("/");
  if (parts.length === 1) {
    return REPO_ROOT_MODULE;
  }
  if (!WORKSPACE_DIRS.has(parts[0]) || parts.length === 2) {
    return parts[0];
  }
  return parts[1].startsWith("@") ? parts[1] : `${parts[0]}/${parts[1]}`;
}

/** Returns the size and modules for a pull request that changes files. */
export function scorePrFiles(files: PrFile[]): PrSizeScore {
  let codeLines = 0;
  let testLines = 0;
  const modules = new Set<string>();
  for (const file of files) {
    const kind = classifyPath(file.path);
    if (kind === "excluded") {
      continue;
    }
    modules.add(moduleForPath(file.path));
    if (kind === "code") {
      codeLines += file.linesChanged;
    } else {
      testLines += file.linesChanged;
    }
  }
  return {
    size: Math.round(codeLines + TEST_LINE_WEIGHT * testLines),
    modules: [...modules].sort(),
  };
}

/** Returns the size bucket for a size, such as "S". */
export function sizeBucket(size: number): string {
  for (const [upperBoundExclusive, bucket] of SIZE_BUCKET_UPPER_BOUNDS) {
    if (size < upperBoundExclusive) {
      return bucket;
    }
  }
  return LARGEST_SIZE_BUCKET;
}

/** Returns the modules bucket for a number of modules, such as "3-4". */
export function modulesBucket(moduleCount: number): string {
  for (const [upperBoundInclusive, bucket] of MODULES_BUCKET_UPPER_BOUNDS) {
    if (moduleCount <= upperBoundInclusive) {
      return bucket;
    }
  }
  return LARGEST_MODULES_BUCKET;
}

/**
 * Returns the labels to add and remove so that the PR carries exactly
 * desiredLabels among the size and modules labels. Labels with other prefixes,
 * like "Type: Bug", are never removed.
 */
export function labelsToSync(
  currentLabels: string[],
  desiredLabels: string[],
): { toAdd: string[]; toRemove: string[] } {
  const currentManaged = currentLabels.filter(
    (label) =>
      label.startsWith(SIZE_LABEL_PREFIX) ||
      label.startsWith(MODULES_LABEL_PREFIX),
  );
  return {
    toAdd: desiredLabels.filter((label) => !currentManaged.includes(label)),
    toRemove: currentManaged.filter((label) => !desiredLabels.includes(label)),
  };
}

async function githubRequest(
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      `GitHub API ${method} [${path}] failed with [${response.status}]: [${await response.text()}]`,
    );
  }
  return response.status === 204 ? undefined : response.json();
}

async function fetchPrFiles(
  token: string,
  repo: string,
  prNumber: number,
): Promise<PrFile[]> {
  const files: PrFile[] = [];
  for (let page = 1; ; page++) {
    // eslint-disable-next-line no-await-in-loop -- a short page is the only signal that there are no more pages
    const pageFiles = (await githubRequest(
      token,
      "GET",
      `/repos/${repo}/pulls/${prNumber}/files?per_page=100&page=${page}`,
    )) as Array<{ filename: string; additions: number; deletions: number }>;
    files.push(
      ...pageFiles.map((file) => ({
        path: file.filename,
        linesChanged: file.additions + file.deletions,
      })),
    );
    if (pageFiles.length < 100) {
      return files;
    }
  }
}

async function main(): Promise<void> {
  const [repo, prNumberArg, ...flags] = process.argv.slice(2);
  const prNumber = Number(prNumberArg);
  const token = process.env["GITHUB_TOKEN"];
  if (!repo || !Number.isInteger(prNumber) || !token) {
    throw new Error(
      "Usage: GITHUB_TOKEN=... node tools/pr-size-labels/pr-size-labels.mts <owner/repo> <pr-number> [--dry-run]",
    );
  }
  const isDryRun = flags.includes("--dry-run");

  const files = await fetchPrFiles(token, repo, prNumber);
  const score = scorePrFiles(files);
  // The API stops listing files at its limit, so the true size is unknown but
  // at least this large.
  const sizeLabel =
    files.length >= GITHUB_PR_FILES_LIMIT
      ? LARGEST_SIZE_BUCKET
      : sizeBucket(score.size);
  const desiredLabels = [
    `${SIZE_LABEL_PREFIX}${sizeLabel}`,
    `${MODULES_LABEL_PREFIX}${modulesBucket(score.modules.length)}`,
  ];

  console.log(
    `PR #${prNumber}: size ${score.size} (${sizeLabel}), modules ${modulesBucket(score.modules.length)}: ${score.modules.join(", ") || "none"}`,
  );

  const issue = (await githubRequest(
    token,
    "GET",
    `/repos/${repo}/issues/${prNumber}`,
  )) as { labels: Array<{ name: string }> };
  const { toAdd, toRemove } = labelsToSync(
    issue.labels.map((label) => label.name),
    desiredLabels,
  );
  if (!toAdd.length && !toRemove.length) {
    console.log("Labels are already up to date.");
    return;
  }
  console.log(
    `Adding [${toAdd.join(", ")}], removing [${toRemove.join(", ")}]`,
  );
  if (isDryRun) {
    return;
  }
  if (toAdd.length) {
    await githubRequest(
      token,
      "POST",
      `/repos/${repo}/issues/${prNumber}/labels`,
      {
        labels: toAdd,
      },
    );
  }
  await Promise.all(
    toRemove.map((label) =>
      githubRequest(
        token,
        "DELETE",
        `/repos/${repo}/issues/${prNumber}/labels/${encodeURIComponent(label)}`,
      ),
    ),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
