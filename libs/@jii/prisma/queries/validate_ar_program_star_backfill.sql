-- Compares StarredProgram (old) with ProgramStar (new) in US_AR before v2 is turned on.
-- It only reads.
--
-- To run it against production: open Cloud SQL Studio in the GCP console, connect to
-- the us_ar database on the production JII instance, and paste this in. Don't run it
-- in another state's database: their old stars have real program IDs and aren't
-- matched by title, so every one would be reported as unmatched_title.
--
-- Old rows are matched to a Program the same way the double-write and the backfill
-- match them: by the first translation's title, among programs that aren't deleted.
--
-- No rows back means the two models agree. Each row returned is one discrepancy:
--   unmatched_title  old star whose title matches no live Program, so it has no new star
--   missing_star     old star that matches a Program but has no starred ProgramStar
--   extra_star       starred ProgramStar with no old star for that resident and title
WITH old_matched AS (
  SELECT sp."pseudonymizedId", sp."title", p."id" AS "programId"
  FROM "StarredProgram" sp
  LEFT JOIN "Program" p
    ON p."translations" -> 0 ->> 'title' = sp."title"
   AND NOT p."deleted"
),
new_starred AS (
  SELECT ps."pseudonymizedId", ps."programId", p."translations" -> 0 ->> 'title' AS "title"
  FROM "ProgramStar" ps
  JOIN "Program" p ON p."id" = ps."programId"
  WHERE ps."starred"
)
SELECT 'unmatched_title' AS issue, o."pseudonymizedId", NULL AS "programId", o."title"
FROM old_matched o
WHERE o."programId" IS NULL

UNION ALL

SELECT 'missing_star', o."pseudonymizedId", o."programId", o."title"
FROM old_matched o
WHERE o."programId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM new_starred n
    WHERE n."pseudonymizedId" = o."pseudonymizedId"
      AND n."programId" = o."programId"
  )

UNION ALL

SELECT 'extra_star', n."pseudonymizedId", n."programId", n."title"
FROM new_starred n
WHERE NOT EXISTS (
  SELECT 1 FROM "StarredProgram" sp
  WHERE sp."pseudonymizedId" = n."pseudonymizedId"
    AND sp."title" = n."title"
)

ORDER BY issue, "pseudonymizedId", "title";
