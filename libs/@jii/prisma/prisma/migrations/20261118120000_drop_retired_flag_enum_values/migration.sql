-- Drop the flag values whose rows 20261117120000_delete_retired_resident_flag_instances deleted.

-- AlterEnum
BEGIN;
CREATE TYPE "ResidentFlagId_new" AS ENUM ('programCatalogV2', 'usAzClassification', 'usAzIonReferral', 'usAzTprEligibility', 'usArMaxCpus', 'usArReBanner', 'usArEdovoHistory', 'usNcRNAAutoEnablement', 'usMaReentry', 'usNeCheckInTool', 'usNycSentenceDatesV1', 'usTnMaintenanceBanner', 'usTnMaintenanceDowntime', 'usNeSuccessPlan');
ALTER TABLE "ResidentFlagInstance" ALTER COLUMN "flagId" TYPE "ResidentFlagId_new" USING ("flagId"::text::"ResidentFlagId_new");
ALTER TYPE "ResidentFlagId" RENAME TO "ResidentFlagId_old";
ALTER TYPE "ResidentFlagId_new" RENAME TO "ResidentFlagId";
DROP TYPE "public"."ResidentFlagId_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "UserFlagId_new" AS ENUM ('intercom');
ALTER TABLE "UserFlagInstance" ALTER COLUMN "flagId" TYPE "UserFlagId_new" USING ("flagId"::text::"UserFlagId_new");
ALTER TYPE "UserFlagId" RENAME TO "UserFlagId_old";
ALTER TYPE "UserFlagId_new" RENAME TO "UserFlagId";
DROP TYPE "public"."UserFlagId_old";
COMMIT;
