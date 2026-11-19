SELECT
  "id",
  "personExternalId",
  "opportunityType",
  "classificationType",
  to_char("assessmentDate", 'YYYY-MM-DD'),
  "calculatedLevel",
  "actualLevel",
  "totalScore",
  "formSchemaVersion",
  "formData"->>'currentLevel',
  "formData"->>'departureReason',
  "formData"->>'trueSecurityLevel',
  "formData"->>'waiverReason',
  "formData"->>'actualPlacementLevel',
  to_char("completedAt", 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  "formData"->>'gender'
FROM "ClassificationForm"
ORDER BY "completedAt", "id";
