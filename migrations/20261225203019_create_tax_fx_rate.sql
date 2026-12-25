-- Up Migration

-- The tax authority's rates for one Tax year and Currency, entered by hand (GLOSSARY: Tax FX rate,
-- ADR-0057): CHF for one unit of the Currency. Either may be absent, and the Tax file then uses the
-- FX rate; a row with neither says nothing, so it is deleted.
CREATE TABLE tax_fx_rate (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_year integer NOT NULL,
  currency char(3) NOT NULL
    CONSTRAINT tax_fx_rate_currency_foreign CHECK (currency ~ '^[A-Z]{3}$' AND currency <> 'CHF'),
  average_rate numeric(20, 10) CONSTRAINT tax_fx_rate_average_positive CHECK (average_rate > 0),
  year_end_rate numeric(20, 10) CONSTRAINT tax_fx_rate_year_end_positive CHECK (year_end_rate > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tax_fx_rate_year_currency_unique UNIQUE (tax_year, currency),
  CONSTRAINT tax_fx_rate_not_empty CHECK (average_rate IS NOT NULL OR year_end_rate IS NOT NULL)
);

-- Down Migration

DROP TABLE tax_fx_rate;
