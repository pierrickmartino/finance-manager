-- Up Migration
-- The Import format that read a previewed file. An Account's format can change until an Import
-- adds a Transaction, and a preview read with another format must not be committed then.
ALTER TABLE import_preview ADD COLUMN import_format text;
UPDATE import_preview p SET import_format = a.import_format FROM account a WHERE a.id = p.account_id;
-- An Account without a format can't import: its previews can't be committed.
DELETE FROM import_preview WHERE import_format IS NULL;
ALTER TABLE import_preview ALTER COLUMN import_format SET NOT NULL;

-- Down Migration
ALTER TABLE import_preview DROP COLUMN import_format;
