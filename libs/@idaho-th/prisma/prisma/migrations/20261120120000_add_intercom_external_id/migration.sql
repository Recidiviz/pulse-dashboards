-- Additive only: the column is filled in by the next Intercom sync for each
-- row (login, digest or the provider sync job). Null means "not yet resolved".
ALTER TABLE "HousingProviderUser" ADD COLUMN "intercomExternalId" TEXT;
ALTER TABLE "HousingStaff" ADD COLUMN "intercomExternalId" TEXT;
