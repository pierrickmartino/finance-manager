-- Up Migration

-- The Cler CSV Import format (`cler_csv`): a Cler e-banking account export.
ALTER TABLE account DROP CONSTRAINT account_import_format_check;
ALTER TABLE account ADD CONSTRAINT account_import_format_check
  CHECK (import_format IN ('camt053', 'ubs_csv', 'ofx', 'viseca_csv', 'cler_csv'));

-- Down Migration
ALTER TABLE account DROP CONSTRAINT account_import_format_check;
ALTER TABLE account ADD CONSTRAINT account_import_format_check
  CHECK (import_format IN ('camt053', 'ubs_csv', 'ofx', 'viseca_csv'));
