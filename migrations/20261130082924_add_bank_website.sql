-- Up Migration

-- A Bank's website, as its bare host name (`ubs.com`): where its logo is fetched from. NULL when
-- none is set, and the Bank shows its monogram instead.
ALTER TABLE bank ADD COLUMN website text
  CONSTRAINT bank_website_check CHECK (website ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$');

-- Down Migration
ALTER TABLE bank DROP COLUMN website;
