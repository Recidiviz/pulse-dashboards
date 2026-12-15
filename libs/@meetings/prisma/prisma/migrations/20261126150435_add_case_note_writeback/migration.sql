-- CreateEnum
CREATE TYPE "CaseNoteWritebackStatus" AS ENUM ('IN_PROGRESS', 'SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "CaseNoteWriteback" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "status" "CaseNoteWritebackStatus" NOT NULL,
    "submittedFields" JSONB NOT NULL,
    "requestedByEmail" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CaseNoteWriteback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CaseNoteWriteback_meetingId_key" ON "CaseNoteWriteback"("meetingId");
