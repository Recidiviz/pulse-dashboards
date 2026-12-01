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

import { describe, expect, it } from "vitest";

import {
  buildPrComment,
  chooseCommentAction,
  findDestructiveStatements,
} from "./jii-destructive-migration-helpers.mts";

const file =
  "libs/@jii/prisma/prisma/migrations/20261120120000_remove_old_flag/migration.sql";
const droppedColumn = {
  file,
  lineNumber: 8,
  description: "drops a column",
  statement: 'ALTER TABLE "public"."Resident" DROP COLUMN "personId";',
};
const droppedTable = {
  file,
  lineNumber: 12,
  description: "drops a table",
  statement: 'DROP TABLE "public"."UsCoStarredProgram";',
};

describe("buildPrComment", () => {
  it("lists each destructive statement with its migration, line and SQL", () => {
    const comment = buildPrComment([droppedColumn]);

    expect(comment).toContain("<!-- jii-check-destructive-migrations -->");
    expect(comment).toContain(
      '| `20261120120000_remove_old_flag` | 8 | drops a column | `ALTER TABLE "public"."Resident" DROP COLUMN "personId";` |',
    );
  });

  it("cuts off long statements so the table stays readable", () => {
    const longStatement = `ALTER TABLE "public"."ResidentFlagInstance" ALTER COLUMN "flagId" TYPE "public"."ResidentFlagId_new" USING ("flagId"::text::"public"."ResidentFlagId_new");`;
    const comment = buildPrComment([
      { ...droppedColumn, statement: longStatement },
    ]);

    expect(comment).toContain(`\`${longStatement.slice(0, 80)}…\``);
    expect(comment).not.toContain(longStatement);
  });

  it("escapes | in statements so they don't break the table", () => {
    const comment = buildPrComment([
      { ...droppedColumn, statement: "SELECT 'a' || 'b';" },
    ]);

    expect(comment).toContain("`SELECT 'a' \\|\\| 'b';`");
  });

  it("says everything's resolved when there's nothing left to list", () => {
    expect(buildPrComment([])).toBe(
      "<!-- jii-check-destructive-migrations -->\n✅ No destructive JII migrations in this PR anymore.",
    );
  });

  it("builds the exact same comment for the same findings, so unchanged PRs aren't re-posted", () => {
    expect(buildPrComment([droppedColumn])).toBe(
      buildPrComment([droppedColumn]),
    );
  });

  it("builds a different comment when a destructive statement is added", () => {
    expect(buildPrComment([droppedColumn, droppedTable])).not.toBe(
      buildPrComment([droppedColumn]),
    );
  });
});

describe("chooseCommentAction", () => {
  const warningComment = buildPrComment([droppedColumn]);
  const resolvedComment = buildPrComment([]);

  it("posts when there are findings and no comment yet", () => {
    expect(chooseCommentAction(undefined, warningComment, true)).toBe("post");
  });

  it("does nothing when the findings haven't changed", () => {
    expect(chooseCommentAction(warningComment, warningComment, true)).toBe(
      "none",
    );
  });

  it("re-posts when the findings changed, so people get notified", () => {
    const withNewStatement = buildPrComment([droppedColumn, droppedTable]);

    expect(chooseCommentAction(warningComment, withNewStatement, true)).toBe(
      "repost",
    );
  });

  it("updates the comment quietly once everything's resolved", () => {
    expect(chooseCommentAction(warningComment, resolvedComment, false)).toBe(
      "update",
    );
  });

  it("does nothing when there are no findings and never was a comment", () => {
    expect(chooseCommentAction(undefined, resolvedComment, false)).toBe("none");
  });
});

describe("findDestructiveStatements", () => {
  it("flags dropped columns and tables", () => {
    const sql = [droppedColumn.statement, droppedTable.statement].join("\n");

    expect(findDestructiveStatements(sql)).toEqual([
      {
        lineNumber: 1,
        description: "drops a column",
        statement: droppedColumn.statement,
      },
      {
        lineNumber: 2,
        description: "drops a table",
        statement: droppedTable.statement,
      },
    ]);
  });

  it("labels every step of Prisma's enum value removal as removing an enum value", () => {
    // The format current Prisma generates, with the "public" schema prefix
    const statements = [
      'CREATE TYPE "public"."ResidentFlagId_new" AS ENUM (\'HIDE_SENTENCE_DATES\');',
      'ALTER TABLE "public"."ResidentFlagInstance" ALTER COLUMN "flagId" TYPE "public"."ResidentFlagId_new" USING ("flagId"::text::"public"."ResidentFlagId_new");',
      'ALTER TYPE "public"."ResidentFlagId" RENAME TO "ResidentFlagId_old";',
      'ALTER TYPE "public"."ResidentFlagId_new" RENAME TO "ResidentFlagId";',
      'DROP TYPE "public"."ResidentFlagId_old";',
    ];

    expect(findDestructiveStatements(statements.join("\n"))).toEqual(
      statements.map((statement, index) => ({
        lineNumber: index + 1,
        description: "removes an enum value",
        statement,
      })),
    );
  });

  it("labels deleting an entire enum as dropping a type", () => {
    const sql = 'DROP TYPE "PreviewStatus";';

    expect(findDestructiveStatements(sql)).toEqual([
      { lineNumber: 1, description: "drops a type", statement: sql },
    ]);
  });

  it("flags renamed columns", () => {
    const sql =
      'ALTER TABLE "public"."Resident" RENAME COLUMN "personId" TO "residentId";';

    expect(findDestructiveStatements(sql)).toEqual([
      { lineNumber: 1, description: "renames something", statement: sql },
    ]);
  });

  it("flags column type changes", () => {
    const sql =
      'ALTER TABLE "public"."UsNcRNA" ALTER COLUMN "createdAt" SET DATA TYPE DATE;';

    expect(findDestructiveStatements(sql)).toEqual([
      { lineNumber: 1, description: "changes a column's type", statement: sql },
    ]);
  });

  it("flags columns becoming required", () => {
    const sql =
      'ALTER TABLE "public"."IncarcerationFacility" ALTER COLUMN "name" SET NOT NULL;';

    expect(findDestructiveStatements(sql)).toEqual([
      { lineNumber: 1, description: "makes a column required", statement: sql },
    ]);
  });

  it("does not flag additive changes", () => {
    const sql = [
      'ALTER TABLE "UserProperties" ADD COLUMN "hideSentenceDates" BOOLEAN NOT NULL DEFAULT false;',
      'CREATE TABLE "ProgramStar" ("id" TEXT NOT NULL);',
      "ALTER TYPE \"ResidentFlagId\" ADD VALUE 'NEW_FLAG';",
      'ALTER TABLE "UsNeCheckIn" ALTER COLUMN "version" DROP NOT NULL;',
    ].join("\n");

    expect(findDestructiveStatements(sql)).toEqual([]);
  });

  it("ignores SQL comments", () => {
    expect(
      findDestructiveStatements(
        '-- DROP COLUMN "personId" was removed earlier',
      ),
    ).toEqual([]);
  });

  it("points at the statement's real line when a comment comes before it", () => {
    const sql = ["-- AlterTable", droppedColumn.statement].join("\n");

    expect(findDestructiveStatements(sql)).toEqual([
      {
        lineNumber: 2,
        description: "drops a column",
        statement: droppedColumn.statement,
      },
    ]);
  });

  it("trims whitespace around the statement", () => {
    const sql = `    ${droppedColumn.statement}   `;

    expect(findDestructiveStatements(sql)[0].statement).toBe(
      droppedColumn.statement,
    );
  });
});
