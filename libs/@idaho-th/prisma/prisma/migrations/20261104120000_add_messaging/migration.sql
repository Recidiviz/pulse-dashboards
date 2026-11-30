-- =============================================================================
-- Housing Tool Messaging V1
--
--   1. MESSAGES thread type: one open-ended staff <-> provider conversation per
--      provider application, alongside the Request Info flow.
--   2. MESSAGE_ATTACHMENT documents, linked to the message they were sent with.
--
-- The new enum values are only ever referenced as text below (never as enum
-- literals), because Postgres cannot use a value added in the same transaction.
-- =============================================================================

-- AlterEnum
ALTER TYPE "public"."ThreadType" ADD VALUE 'MESSAGES';

-- AlterEnum
ALTER TYPE "public"."HousingApplicationDocumentType" ADD VALUE 'MESSAGE_ATTACHMENT';

-- AlterTable
ALTER TABLE "public"."HousingApplicationDocument" ADD COLUMN "messageId" TEXT;

-- CreateIndex
CREATE INDEX "HousingApplicationDocument_messageId_idx" ON "public"."HousingApplicationDocument"("messageId");

-- CreateIndex
CREATE INDEX "ThreadMessage_threadId_senderType_readAt_idx" ON "public"."ThreadMessage"("threadId", "senderType", "readAt");

-- AddForeignKey
ALTER TABLE "public"."HousingApplicationDocument" ADD CONSTRAINT "HousingApplicationDocument_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "public"."ThreadMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A message link only makes sense on a message attachment. Compared as text so
-- the new enum value is not used as an enum literal in this transaction.
ALTER TABLE "public"."HousingApplicationDocument" ADD CONSTRAINT "HousingApplicationDocument_messageId_type_check"
  CHECK ("messageId" IS NULL OR "documentType"::text = 'MESSAGE_ATTACHMENT');
