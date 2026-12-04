-- Up Migration

-- A credit card Account (`credit_card`): its balance is negative, as purchases are money out, so
-- it counts against Net worth as a loan's does.
ALTER TABLE account DROP CONSTRAINT account_kind_check;
ALTER TABLE account ADD CONSTRAINT account_kind_check
  CHECK (kind IN ('current', 'savings', '3a', 'loan', 'credit_card'));

-- Down Migration
ALTER TABLE account DROP CONSTRAINT account_kind_check;
ALTER TABLE account ADD CONSTRAINT account_kind_check
  CHECK (kind IN ('current', 'savings', '3a', 'loan'));
