-- AlterTable
ALTER TABLE "public"."Client" ADD COLUMN IF NOT EXISTS "lastCaseNoteDate" DATE,
ADD COLUMN IF NOT EXISTS "lastCaseNoteAuthor" TEXT,
ADD COLUMN IF NOT EXISTS "lastCaseNoteText" TEXT;
