-- Moves both approvals decisions onto the staff row, with one cohort-neutral
-- release decision for every cohort. Backfills before anything is dropped.
-- Parameter-free; takes no user input.
-- One-way: the cohort-specific values collapse into GRANTED/DENIED and the old
-- columns are dropped, so there is no down migration. Snapshot the DB first.

-- Recreate ReleaseDecision (not ADD VALUE) so the backfill below can use the
-- new values inside this transaction. The old type stays until the home plan
-- column that uses it has been read.
ALTER TYPE "public"."ReleaseDecision" RENAME TO "ReleaseDecision_old";
CREATE TYPE "public"."ReleaseDecision" AS ENUM ('GRANTED', 'DENIED', 'NOT_APPLICABLE');

-- AlterTable
ALTER TABLE "public"."StaffHousingApplication"
  ADD COLUMN "releaseDecision" "public"."ReleaseDecision",
  ADD COLUMN "homePlanInvestigation" "public"."HomePlanInvestigationResult",
  ADD COLUMN "approvalsAt" TIMESTAMP(3);

-- Pass 1, no join: a Termer/PV can hold a Parole Commission decision before
-- any home plan exists.
UPDATE "public"."StaffHousingApplication"
SET "releaseDecision" = (CASE "paroleCommissionDecision"::text
    WHEN 'PAROLE_GRANTED' THEN 'GRANTED'
    WHEN 'PAROLE_DENIED' THEN 'DENIED'
    WHEN 'NOT_APPLICABLE' THEN 'NOT_APPLICABLE'
  END)::"public"."ReleaseDecision"
WHERE "paroleCommissionDecision" IS NOT NULL;

-- Pass 2: the Rider decision fills only what pass 1 left empty, so the Parole
-- Commission column wins when both are set (a reverted v4 commit wrote Riders
-- there). The investigation and its timestamp come over unchanged.
UPDATE "public"."StaffHousingApplication" AS s
SET "releaseDecision" = COALESCE(
      s."releaseDecision",
      (CASE hp."releaseDecision"::text
        WHEN 'PROBATION_GRANTED' THEN 'GRANTED'
        WHEN 'PROBATION_DENIED' THEN 'DENIED'
      END)::"public"."ReleaseDecision"
    ),
    "homePlanInvestigation" = hp."homePlanInvestigation",
    "approvalsAt" = hp."approvalsAt"
FROM "public"."HousingApplicationHomePlan" AS hp
WHERE hp."applicationId" = s."applicationId";

-- Old Parole Commission events read as release-decision events. The
-- description is stored pre-rendered, so it is rewritten with the new labels.
UPDATE "public"."HousingApplicationTimelineEvent" AS e
SET "metadata" = jsonb_build_object('decision', m."decision"),
    "description" = 'Release decision recorded: ' || m."label"
FROM (
  VALUES
    ('PAROLE_GRANTED', 'GRANTED', 'Probation/parole granted'),
    ('PAROLE_DENIED', 'DENIED', 'Probation/parole denied'),
    ('NOT_APPLICABLE', 'NOT_APPLICABLE', 'Not applicable (sentence fully served)')
) AS m("old", "decision", "label")
WHERE e."eventType" = 'PAROLE_COMMISSION_DECISION_RECORDED'
  AND e."metadata"->>'decision' = m."old";

ALTER TYPE "public"."TimelineEventType" RENAME VALUE 'PAROLE_COMMISSION_DECISION_RECORDED' TO 'RELEASE_DECISION_RECORDED';

-- AlterEnum (not used below, so ADD VALUE is safe inside this transaction)
ALTER TYPE "public"."TimelineEventType" ADD VALUE 'HOME_PLAN_INVESTIGATION_RECORDED' AFTER 'RELEASE_DECISION_RECORDED';

-- DropIndex
DROP INDEX "public"."HousingApplicationHomePlan_homePlanInvestigation_idx";

-- AlterTable
ALTER TABLE "public"."HousingApplicationHomePlan"
  DROP COLUMN "releaseDecision",
  DROP COLUMN "homePlanInvestigation",
  DROP COLUMN "approvalsAt",
  DROP COLUMN "approvalsByStaffPseudonymizedId";

ALTER TABLE "public"."StaffHousingApplication" DROP COLUMN "paroleCommissionDecision";

-- DropEnum
DROP TYPE "public"."ReleaseDecision_old";
DROP TYPE "public"."ParoleCommissionDecision";
