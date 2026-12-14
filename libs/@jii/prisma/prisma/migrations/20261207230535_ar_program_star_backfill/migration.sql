-- Backfill ProgramStar from StarredProgram in US_AR, so stars that predate double-writing
-- carry over to the new model.
--
-- Migrations run in every state's database, so this is gated on the database
-- name. Old AR rows have no program IDs, so the Program is matched by its first
-- translation's title, the same lookup the setStarredProgram double-write uses.
-- Rows that already have a ProgramStar are ignored (the double-write has 
-- already handled these).
DO $$
BEGIN
  IF current_database() IN ('us_ar', 'us_ar_demo') THEN
    INSERT INTO "ProgramStar" ("pseudonymizedId", "programId", "starred", "createdAt", "updatedAt")
    SELECT sp."pseudonymizedId", p."id", true, sp."createdAt", CURRENT_TIMESTAMP
    FROM "StarredProgram" sp
    -- same as the join in setStarredProgram
    JOIN "Program" p
      ON p."translations" -> 0 ->> 'title' = sp."title"
     AND NOT p."deleted"
    --  if a ProgramStar row already exists, we defer to that
    ON CONFLICT ("pseudonymizedId", "programId") DO NOTHING;
  END IF;
END $$;
