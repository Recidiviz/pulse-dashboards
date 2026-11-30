-- Unread counts now span every thread of a provider application, not only
-- MESSAGES. Before that, nothing set readAt on revoke messages or on CM replies
-- to info requests, so every existing one would show as a new message.
-- Provider-sent info requests already tracked readAt (staff open marks them
-- read), so a NULL there is a real unread and is left alone.
UPDATE "public"."ThreadMessage" m
SET "readAt" = now()
FROM "public"."ProviderApplicationThread" t
WHERE m."threadId" = t."id"
  AND m."readAt" IS NULL
  AND (
    (t."type" = 'INFO_REQUEST' AND m."senderType" = 'STAFF')
    OR t."type" = 'CONDITIONAL_APPROVAL_REVOKED'
  );
