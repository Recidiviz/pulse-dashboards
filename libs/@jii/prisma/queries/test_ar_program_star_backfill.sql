-- Manual test for the 20261207230535_ar_program_star_backfill migration and for
-- validate_ar_program_star_backfill.sql. Everything runs inside transactions that
-- are rolled back, so the databases are left as they were.
--
-- Runs against the local test Postgres instance (port 6509), never the dev instance
-- (6508): Part 1 deletes every row in both star tables, and only the rollback keeps
-- that from sticking. The test instance's us_ar and us_co databases are created by the
-- e2e setup (scripts/initDbs.mts with IS_E2E=true) and hold nothing worth keeping.
--
-- First bring those databases up to date:
--   nx prisma-reset @jii/prisma -c e2e --force
--
-- Then run this from the repo root:
--   PGPASSWORD=postgres psql -h localhost -p 6509 -U postgres -d us_ar \
--     -f libs/@jii/prisma/queries/test_ar_program_star_backfill.sql
--
-- Part 1 runs in us_ar. It clears both star tables, adds made-up programs and stars,
-- runs the migration and the validation query, and checks both against the expected
-- results. Part 2 connects to us_co on the same instance, a real state database with the
-- same schema, to check that the migration does nothing outside AR.
--
-- A failed check raises an error and psql stops; the open transaction is rolled back.
--
-- Cases (old = StarredProgram, new = ProgramStar):
--   test-1  old star only, with an old createdAt          → backfilled, createdAt kept
--   test-2  old star + new star marked unstarred         → left unstarred (missing_star)
--   test-3  old star whose title matches no program      → nothing (unmatched_title)
--   test-4  new star only                                → unchanged (extra_star)
--   test-5  old and new star already in sync             → unchanged
--   test-6  old star whose title matches a deleted program → nothing (unmatched_title)
--   test-7  old star matching only a Spanish title       → nothing (unmatched_title)

\set ON_ERROR_STOP on

-- Checked on the client: inside Docker both instances listen on 5432, so the server
-- can't tell them apart.
SELECT :'PORT' = '6509' AS on_test_instance \gset
\if :on_test_instance
\else
  \echo 'Refusing to run: connect to the test instance on port 6509, not port' :PORT
  \quit
\endif

\echo '=== Part 1: backfill in us_ar'
BEGIN;

DO $$
BEGIN
  IF current_database() <> 'us_ar' THEN
    RAISE EXCEPTION 'Part 1 must run in us_ar, not %', current_database();
  END IF;
END $$;

DELETE FROM "ProgramStar";
DELETE FROM "StarredProgram";

INSERT INTO "ProgramCategory" ("id", "translations")
VALUES ('test-category', '[{"lang": "en", "name": "Test category"}]');

INSERT INTO "Program" ("id", "categoryId", "translations", "deleted") VALUES
  ('test-program-1', 'test-category',
   '[{"lang": "en", "title": "Test Program One"}, {"lang": "es", "title": "Programa de Prueba Uno"}]', false),
  ('test-program-2', 'test-category',
   '[{"lang": "en", "title": "Test Program Two"}]', false),
  ('test-program-deleted', 'test-category',
   '[{"lang": "en", "title": "Test Program Deleted"}]', true);

INSERT INTO "StarredProgram" ("pseudonymizedId", "programId", "title", "createdAt") VALUES
  ('test-1', '', 'Test Program One',       '2026-01-01'),
  ('test-2', '', 'Test Program One',       '2026-01-02'),
  ('test-3', '', 'Nonexistent program',    '2026-01-03'),
  ('test-5', '', 'Test Program Two',       '2026-01-05'),
  ('test-6', '', 'Test Program Deleted',   '2026-01-06'),
  ('test-7', '', 'Programa de Prueba Uno', '2026-01-07');

-- distinct dates, so the checks below can tell that the migration didn't touch these
INSERT INTO "ProgramStar" ("pseudonymizedId", "programId", "starred", "createdAt", "updatedAt") VALUES
  ('test-2', 'test-program-1', false, '2026-02-02', '2026-02-02'),
  ('test-4', 'test-program-2', true,  '2026-02-04', '2026-02-04'),
  ('test-5', 'test-program-2', true,  '2026-02-05', '2026-02-05');

\echo '--- running migration'
\ir ../prisma/migrations/20261207230535_ar_program_star_backfill/migration.sql

\echo '--- ProgramStar after migration'
SELECT "pseudonymizedId", "programId", "starred", "createdAt"::date AS created, "updatedAt"::date AS updated
FROM "ProgramStar"
ORDER BY 1;

DO $$
DECLARE
  diff int;
BEGIN
  WITH expected ("pseudonymizedId", "programId", "starred", created, updated) AS (
    VALUES
      ('test-1', 'test-program-1', true,  DATE '2026-01-01', CURRENT_DATE),
      ('test-2', 'test-program-1', false, DATE '2026-02-02', DATE '2026-02-02'),
      ('test-4', 'test-program-2', true,  DATE '2026-02-04', DATE '2026-02-04'),
      ('test-5', 'test-program-2', true,  DATE '2026-02-05', DATE '2026-02-05')
  ),
  actual AS (
    SELECT "pseudonymizedId", "programId", "starred", "createdAt"::date, "updatedAt"::date
    FROM "ProgramStar"
  )
  SELECT count(*) INTO diff FROM (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  ) d;

  IF diff > 0 THEN
    RAISE EXCEPTION 'ProgramStar after migration does not match expected (% differing rows)', diff;
  END IF;
  RAISE NOTICE 'PASS: ProgramStar matches expected';
END $$;

\echo '--- validation query'
-- read into a variable because psql won't continue a statement across \ir; the path
-- is relative to the working directory, hence running from the repo root
\set validation_sql `cat libs/@jii/prisma/queries/validate_ar_program_star_backfill.sql`
CREATE TEMP TABLE validation_result AS :validation_sql;
SELECT * FROM validation_result ORDER BY issue, "pseudonymizedId";

DO $$
DECLARE
  diff int;
BEGIN
  WITH expected (issue, "pseudonymizedId") AS (
    VALUES
      ('extra_star',      'test-4'),
      ('missing_star',    'test-2'),
      ('unmatched_title', 'test-3'),
      ('unmatched_title', 'test-6'),
      ('unmatched_title', 'test-7')
  ),
  actual AS (
    SELECT issue, "pseudonymizedId" FROM validation_result
  )
  SELECT count(*) INTO diff FROM (
    (SELECT * FROM expected EXCEPT SELECT * FROM actual)
    UNION ALL
    (SELECT * FROM actual EXCEPT SELECT * FROM expected)
  ) d;

  IF diff > 0 THEN
    RAISE EXCEPTION 'Validation query results do not match expected (% differing rows)', diff;
  END IF;
  RAISE NOTICE 'PASS: validation query matches expected';
END $$;

ROLLBACK;

\echo '=== Part 2: no-op outside AR'
\connect us_co
BEGIN;

INSERT INTO "ProgramCategory" ("id", "translations")
VALUES ('test-category', '[{"lang": "en", "name": "Test category"}]');

INSERT INTO "Program" ("id", "categoryId", "translations")
VALUES ('test-program-1', 'test-category', '[{"lang": "en", "title": "Test Program One"}]');

INSERT INTO "StarredProgram" ("pseudonymizedId", "programId", "title")
VALUES ('test-1', 'test-program-1', 'Test Program One');

-- compare the whole table, so the check also covers any data already in the database
CREATE TEMP TABLE star_count_before AS SELECT count(*) AS n FROM "ProgramStar";

\echo '--- running migration'
\ir ../prisma/migrations/20261207230535_ar_program_star_backfill/migration.sql

DO $$
DECLARE
  before_count bigint := (SELECT n FROM star_count_before);
  after_count bigint := (SELECT count(*) FROM "ProgramStar");
BEGIN
  IF after_count <> before_count THEN
    RAISE EXCEPTION 'Migration changed the ProgramStar row count in % from % to %',
      current_database(), before_count, after_count;
  END IF;
  RAISE NOTICE 'PASS: migration did nothing in % (% ProgramStar rows before and after)',
    current_database(), after_count;
END $$;

ROLLBACK;
