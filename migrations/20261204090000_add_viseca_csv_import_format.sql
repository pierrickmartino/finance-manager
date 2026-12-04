-- Up Migration

-- The Viseca CSV Import format (`viseca_csv`): a Viseca credit card bill, imported into a credit
-- card Account.
ALTER TABLE account DROP CONSTRAINT account_import_format_check;
ALTER TABLE account ADD CONSTRAINT account_import_format_check
  CHECK (import_format IN ('camt053', 'ubs_csv', 'ofx', 'viseca_csv'));

-- Down Migration
ALTER TABLE account DROP CONSTRAINT account_import_format_check;
ALTER TABLE account ADD CONSTRAINT account_import_format_check
  CHECK (import_format IN ('camt053', 'ubs_csv', 'ofx'));
