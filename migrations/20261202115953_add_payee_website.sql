-- Up Migration

-- A Payee's website, as its bare host name (`netflix.com`): where its logo is fetched from, as a
-- Bank's is. NULL when none is set, and the Payee shows its monogram instead.
ALTER TABLE payee ADD COLUMN website text
  CONSTRAINT payee_website_check CHECK (website ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$');

-- Down Migration
ALTER TABLE payee DROP COLUMN website;
