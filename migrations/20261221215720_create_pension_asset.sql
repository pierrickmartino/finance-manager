-- Up Migration

-- A pension fund or vested benefits balance of one Holder (ADR-0047). It is not an Account: it has
-- no Bank, Transactions or Import, and no Currency, being valued in the Base currency (CHF) only.
-- Two may share a name: each Holder can have a "Pension fund". A Holder it names can't be deleted.
CREATE TABLE pension_asset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT pension_asset_name_not_blank CHECK (btrim(name) <> ''),
  holder_id uuid NOT NULL REFERENCES holder (id) ON DELETE RESTRICT,
  type text NOT NULL CONSTRAINT pension_asset_type_valid
    CHECK (type IN ('pension_fund', 'vested_benefits')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX pension_asset_holder_id_idx ON pension_asset (holder_id);

-- What a Pension asset is worth on a date, before tax, entered by hand from its certificate, in CHF
-- minor units. At most one per date; a last value of zero closes it. Deleted with its Pension asset.
CREATE TABLE pension_asset_value (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pension_asset_id uuid NOT NULL REFERENCES pension_asset (id) ON DELETE CASCADE,
  date date NOT NULL,
  amount_minor bigint NOT NULL
    CONSTRAINT pension_asset_value_amount_not_negative CHECK (amount_minor >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pension_asset_value_date_unique UNIQUE (pension_asset_id, date)
);

-- Down Migration

DROP TABLE pension_asset_value;
DROP TABLE pension_asset;
