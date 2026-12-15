-- Up Migration

-- A property the household owns, named by the user (ADR-0045). It is not an Account: it has no
-- Bank, Transactions or Import, and no Currency, being valued in the Base currency (CHF) only.
CREATE TABLE real_estate (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT real_estate_name_not_blank CHECK (btrim(name) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX real_estate_name_unique ON real_estate (lower(name));

-- What a Real Estate is worth on a date, entered by hand, in CHF minor units. At most one per
-- date; zero records a sale. Deleted with its Real Estate.
CREATE TABLE valuation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  real_estate_id uuid NOT NULL REFERENCES real_estate (id) ON DELETE CASCADE,
  date date NOT NULL,
  amount_minor bigint NOT NULL CONSTRAINT valuation_amount_not_negative CHECK (amount_minor >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valuation_real_estate_date_unique UNIQUE (real_estate_id, date)
);

-- Down Migration

DROP TABLE valuation;
DROP TABLE real_estate;
