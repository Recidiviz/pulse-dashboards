-- Delete instances of resident flags that are no longer referenced in code
DELETE FROM "ResidentFlagInstance"
WHERE "flagId" IN (
  'usNeGoodTimeAlerts',
  'usNeChecklistDocuments',
  'usAzFslImprovements',
  'usCoV1Experience',
  'usCoEdovoV1',
  'usCoEdovoCredits',
  'usArFslImprovements',
  'usMaSentenceDatesV1',
  'usCoMrdOverride',
  'usCoMrdOverrideFullState',
  'usArEdovoCredits'
);

-- Delete instances of user flags that are no longer referenced in code
DELETE FROM "UserFlagInstance" WHERE "flagId" = 'useNewResidentData';
