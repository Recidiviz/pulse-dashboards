-- Cloud SQL exports have no header option, so the first branch writes one.
-- Raw data import rejects an empty file, and this keeps the file from being empty.
SELECT
  "id",
  "personExternalId",
  "opportunityType",
  "classificationType",
  "assessmentDate",
  "calculatedLevel",
  "actualLevel",
  "totalScore",
  "formSchemaVersion",
  "currentLevel",
  "departureReason",
  "trueSecurityLevel",
  "waiverReason",
  "actualPlacementLevel",
  "completedAt",
  "gender"
FROM (
  SELECT
    0 AS "rowGroup",
    NULL::timestamp AS "sortCompletedAt",
    'id' AS "id",
    'personExternalId' AS "personExternalId",
    'opportunityType' AS "opportunityType",
    'classificationType' AS "classificationType",
    'assessmentDate' AS "assessmentDate",
    'calculatedLevel' AS "calculatedLevel",
    'actualLevel' AS "actualLevel",
    'totalScore' AS "totalScore",
    'formSchemaVersion' AS "formSchemaVersion",
    'currentLevel' AS "currentLevel",
    'departureReason' AS "departureReason",
    'trueSecurityLevel' AS "trueSecurityLevel",
    'waiverReason' AS "waiverReason",
    'actualPlacementLevel' AS "actualPlacementLevel",
    'completedAt' AS "completedAt",
    'gender' AS "gender"
  UNION ALL
  SELECT
    1,
    "completedAt",
    "id",
    "personExternalId",
    "opportunityType",
    "classificationType",
    to_char("assessmentDate", 'YYYY-MM-DD'),
    "calculatedLevel",
    "actualLevel",
    "totalScore"::text,
    "formSchemaVersion",
    "formData"->>'currentLevel',
    "formData"->>'departureReason',
    "formData"->>'trueSecurityLevel',
    "formData"->>'waiverReason',
    "formData"->>'actualPlacementLevel',
    to_char("completedAt", 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    "formData"->>'gender'
  FROM "ClassificationForm"
) "exportRows"
ORDER BY "rowGroup", "sortCompletedAt", "id";
