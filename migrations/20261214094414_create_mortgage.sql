-- Up Migration

-- A debt secured on one of the household's homes, named by the user, made up of Tranches.
CREATE TABLE mortgage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT mortgage_name_not_blank CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX mortgage_name_unique ON mortgage (lower(name));

-- A Tranche is a role of a loan Account, not an Account kind (ADR-0042): the terms below make
-- that Account a Tranche of one Mortgage, so a loan Account belongs to at most one Mortgage. A
-- Tranche's balance is always computed from its opening balance and Transactions; a loan Account
-- without terms keeps the snapshot-only behaviour. The Tranches of one Mortgage may be at
-- different Banks. The rate is in basis points: the fixed rate, or for SARON the bank's margin
-- (no SARON history is kept). A SARON Tranche may have no Maturity date; a fixed one must.
CREATE TABLE tranche (
  account_id uuid PRIMARY KEY REFERENCES account (id) ON DELETE CASCADE,
  mortgage_id uuid NOT NULL REFERENCES mortgage (id) ON DELETE RESTRICT,
  rate_type text NOT NULL CONSTRAINT tranche_rate_type_check CHECK (rate_type IN ('fixed', 'saron')),
  rate_basis_points integer NOT NULL CONSTRAINT tranche_rate_check CHECK (rate_basis_points >= 0),
  start_date date NOT NULL,
  maturity_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tranche_maturity_after_start CHECK (maturity_date > start_date),
  CONSTRAINT tranche_fixed_has_maturity CHECK (rate_type = 'saron' OR maturity_date IS NOT NULL)
);

CREATE INDEX tranche_by_mortgage ON tranche (mortgage_id);

-- Down Migration

DROP TABLE tranche;
DROP TABLE mortgage;
