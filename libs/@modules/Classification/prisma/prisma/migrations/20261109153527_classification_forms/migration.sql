-- CreateTable
CREATE TABLE "ClassificationForm" (
    "id" TEXT NOT NULL,
    "personExternalId" TEXT NOT NULL,
    "opportunityType" TEXT NOT NULL,
    "classificationType" TEXT NOT NULL,
    "assessmentDate" DATE NOT NULL,
    "calculatedLevel" TEXT NOT NULL,
    "actualLevel" TEXT NOT NULL,
    "totalScore" DOUBLE PRECISION,
    "formSchemaVersion" TEXT NOT NULL,
    "formData" JSONB NOT NULL,
    "completedByEmail" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idempotencyKey" TEXT NOT NULL,

    CONSTRAINT "ClassificationForm_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClassificationForm_idempotencyKey_key" ON "ClassificationForm"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ClassificationForm_personExternalId_assessmentDate_idx" ON "ClassificationForm"("personExternalId", "assessmentDate" DESC);
