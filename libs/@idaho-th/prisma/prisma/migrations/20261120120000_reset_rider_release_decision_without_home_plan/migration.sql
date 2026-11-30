-- A Rider's release decision now opens together with the home plan, so a
-- decision saved before a home plan was selected is no longer valid state.
-- Clears it for open Riders with no home plan. Closed cases keep theirs (a
-- Denied one is why the case closed) and Termer/PV keep theirs (they may
-- still record it before a home plan exists). Timeline events stay as history.
-- Parameter-free; takes no user input. Data-only, no schema change.
-- One-way: the cleared values are not kept, so there is no down migration.
UPDATE "public"."StaffHousingApplication" AS s
SET "releaseDecision" = NULL
FROM "public"."HousingApplication" AS a
WHERE a."id" = s."applicationId"
  AND s."releaseDecision" IS NOT NULL
  AND s."stage" <> 'CLOSED'
  AND lower(btrim(a."formData"->>'legalCurrentStatus')) = 'rider'
  AND NOT EXISTS (
    SELECT 1
    FROM "public"."HousingApplicationHomePlan" AS hp
    WHERE hp."applicationId" = s."applicationId"
  );
