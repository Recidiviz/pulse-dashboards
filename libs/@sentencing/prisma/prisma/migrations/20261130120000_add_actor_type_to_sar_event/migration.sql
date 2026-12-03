-- CreateEnum
CREATE TYPE "SAREventActorType" AS ENUM ('Staff', 'Recidiviz', 'System');

-- AlterTable
-- Every existing event came from the import, so the default marks them
-- System. It also keeps an import still running the previous build writing
-- events during the deploy, since that build doesn't set actorType.
ALTER TABLE "SAREvent" ADD COLUMN "actorType" "SAREventActorType" NOT NULL DEFAULT 'System';
