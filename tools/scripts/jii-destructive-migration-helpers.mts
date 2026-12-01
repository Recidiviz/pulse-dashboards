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

// Finds destructive statements in JII migrations and builds the PR comment for them. Used by
// jii-check-destructive-migrations.mts, which handles reading git and talking to GitHub.

const PLAYBOOK_URL =
  "https://app.notion.com/p/recidiviz/Adding-a-column-to-a-JII-table-How-to-run-the-migration-job-manually-before-the-prod-deploy-3fe7889f4d1980259fdfc0637f9c687a";

// SQL that removes or tightens something the running server may still use. The first matching
// pattern wins, so more specific patterns go first. To flag another kind of change, add it here.
const DESTRUCTIVE_PATTERNS = [
  // Prisma removes an enum value by rebuilding the type through temporary "<Enum>_new" and
  // "<Enum>_old" types. Matching those names here keeps the generic rename and type-change
  // patterns below from mislabeling it.
  { pattern: /"\w+_(?:new|old)"/i, description: "removes an enum value" },

  { pattern: /\bDROP\s+TABLE\b/i, description: "drops a table" },
  { pattern: /\bDROP\s+COLUMN\b/i, description: "drops a column" },
  { pattern: /\bDROP\s+TYPE\b/i, description: "drops a type" },
  { pattern: /\bRENAME\b/i, description: "renames something" },
  {
    pattern: /\bALTER\s+COLUMN\b.*\bTYPE\b/i,
    description: "changes a column's type",
  },
  { pattern: /\bSET\s+NOT\s+NULL\b/i, description: "makes a column required" },
];

// Hidden text that identifies this script's PR comment among everyone else's, so later runs can
// find it to replace or update it
export const COMMENT_MARKER = "<!-- jii-check-destructive-migrations -->";

// Longer statements are cut off in the PR comment so its table stays readable
const MAX_STATEMENT_LENGTH = 80;

type DestructiveStatement = {
  /** Matches the line number your editor shows for the file. */
  lineNumber: number;
  description: string;
  /** The SQL on that line, without surrounding whitespace. */
  statement: string;
};

export type DestructiveMigration = DestructiveStatement & { file: string };

/** Returns each line of a migration that matches one of the destructive patterns. */
export function findDestructiveStatements(sql: string): DestructiveStatement[] {
  const destructiveStatements: DestructiveStatement[] = [];

  sql.split("\n").forEach((lineText, index) => {
    // Prisma labels each statement with a comment like "-- DropTable", which isn't SQL
    if (lineText.trim().startsWith("--")) return;

    const match = DESTRUCTIVE_PATTERNS.find(({ pattern }) =>
      pattern.test(lineText),
    );
    if (match) {
      destructiveStatements.push({
        lineNumber: index + 1, // Array indexes start at 0, line numbers at 1
        description: match.description,
        statement: lineText.trim(),
      });
    }
  });

  return destructiveStatements;
}

/**
 * Returns a statement shortened to MAX_STATEMENT_LENGTH, with any "|" escaped so it can't break
 * the PR comment's table.
 */
function formatStatementForTable(statement: string): string {
  const shortened =
    statement.length > MAX_STATEMENT_LENGTH
      ? `${statement.slice(0, MAX_STATEMENT_LENGTH)}…`
      : statement;
  return shortened.replaceAll("|", "\\|");
}

/**
 * Returns the PR comment listing every destructive statement.
 */
export function buildPrComment(
  destructiveMigrations: DestructiveMigration[],
): string {
  if (destructiveMigrations.length === 0) {
    return `${COMMENT_MARKER}\n✅ No destructive JII migrations in this PR anymore.`;
  }

  const tableRows = destructiveMigrations.map(
    ({ file, lineNumber, description, statement }) => {
      const migrationName = file.split("/").at(-2);
      return `| \`${migrationName}\` | ${lineNumber} | ${description} | \`${formatStatementForTable(statement)}\` |`;
    },
  );

  return [
    COMMENT_MARKER,
    "### ⚠️ Destructive JII migrations",
    "",
    "This PR has migrations that could break the server that's still running during a deploy. " +
      `Check the [playbook](${PLAYBOOK_URL}) for how to ship them before merging.`,
    "",
    "| Migration | Line | Change | Statement |",
    "| --- | --- | --- | --- |",
    ...tableRows,
  ].join("\n");
}

type CommentAction = "post" | "repost" | "update" | "none";

/**
 * Returns what to do with this script's PR comment. When the findings change, it re-posts the
 * comment so it lands as the latest and notifies people. When nothing changes, it stays quiet.
 */
export function chooseCommentAction(
  existingCommentBody: string | undefined,
  newCommentBody: string,
  hasDestructiveMigrations: boolean,
): CommentAction {
  if (existingCommentBody === newCommentBody) return "none";

  if (hasDestructiveMigrations) {
    return existingCommentBody === undefined ? "post" : "repost";
  }

  // When we hit this case - everything's resolved, so an edit is enough (no need to notify anyone)
  return existingCommentBody === undefined ? "none" : "update";
}
