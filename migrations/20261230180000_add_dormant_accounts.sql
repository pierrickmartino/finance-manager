-- Up Migration

-- Dormant (GLOSSARY): the user expects no new movement on the Account, so it is never Stale. Only
-- an imported Account is ever checked for that.
ALTER TABLE account ADD COLUMN is_dormant boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT account_dormant_only_imported CHECK (NOT is_dormant OR import_format IS NOT NULL);

-- Whether the Import ended its Account's Dormant state and opened on the balance the Account
-- already had: the days before it were quiet, so they are no Gap (GLOSSARY: Gap).
ALTER TABLE import ADD COLUMN follows_quiet_days boolean NOT NULL DEFAULT false;

-- Down Migration

ALTER TABLE import DROP COLUMN follows_quiet_days;
ALTER TABLE account DROP CONSTRAINT account_dormant_only_imported, DROP COLUMN is_dormant;
