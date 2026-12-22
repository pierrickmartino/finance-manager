-- Up Migration
-- A row of an Import can take over a Manual transaction (ADR-0049).
ALTER TABLE import ADD COLUMN linked_count integer NOT NULL DEFAULT 0;

-- What the user had typed on each Transaction an Import linked, so that undoing the Import can
-- turn it back into that Manual transaction. Deleted once undone.
CREATE TABLE import_link (
  transaction_id uuid PRIMARY KEY REFERENCES "transaction" (id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES import (id) ON DELETE RESTRICT,
  typed_booking_date date NOT NULL,
  typed_description text NOT NULL,
  typed_counterparty_name text
);
CREATE INDEX import_link_import ON import_link (import_id);

-- Bank fields of an imported Transaction stay immutable, except when undoing the Import that
-- linked it (ADR-0049).
CREATE OR REPLACE FUNCTION transaction_bank_fields_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT OLD.is_manual AND (
       NEW.account_id IS DISTINCT FROM OLD.account_id
    OR NEW.import_id IS DISTINCT FROM OLD.import_id
    OR NEW.is_manual IS DISTINCT FROM OLD.is_manual
    OR NEW.booking_date IS DISTINCT FROM OLD.booking_date
    OR NEW.value_date IS DISTINCT FROM OLD.value_date
    OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.fingerprint IS DISTINCT FROM OLD.fingerprint
    OR NEW.bank_reference IS DISTINCT FROM OLD.bank_reference
    OR NEW.raw_description IS DISTINCT FROM OLD.raw_description
    OR NEW.counterparty_name IS DISTINCT FROM OLD.counterparty_name
    OR NEW.counterparty_iban IS DISTINCT FROM OLD.counterparty_iban
    OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
    OR NEW.bundled_details IS DISTINCT FROM OLD.bundled_details
  )
  -- The one exception: its undone Import had linked it, and it gets back exactly what was typed.
  AND NOT (
        NEW.is_manual
    AND NEW.account_id = OLD.account_id
    AND NEW.amount_minor = OLD.amount_minor
    AND NEW.currency = OLD.currency
    AND num_nonnulls(NEW.import_id, NEW.value_date, NEW.fingerprint, NEW.bank_reference,
          NEW.counterparty_iban, NEW.payment_reference, NEW.bundled_details) = 0
    AND EXISTS (
      SELECT 1 FROM import_link l JOIN import i ON i.id = l.import_id
      WHERE l.transaction_id = OLD.id AND l.import_id = OLD.import_id
        AND i.undone_at IS NOT NULL
        AND l.typed_booking_date = NEW.booking_date
        AND l.typed_description = NEW.raw_description
        AND l.typed_counterparty_name IS NOT DISTINCT FROM NEW.counterparty_name)
  ) THEN
    RAISE EXCEPTION 'The bank fields of an imported Transaction cannot change'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'transaction_bank_fields_immutable';
  END IF;
  RETURN NEW;
END;
$$;

-- Down Migration
CREATE OR REPLACE FUNCTION transaction_bank_fields_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT OLD.is_manual AND (
       NEW.account_id IS DISTINCT FROM OLD.account_id
    OR NEW.import_id IS DISTINCT FROM OLD.import_id
    OR NEW.is_manual IS DISTINCT FROM OLD.is_manual
    OR NEW.booking_date IS DISTINCT FROM OLD.booking_date
    OR NEW.value_date IS DISTINCT FROM OLD.value_date
    OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.fingerprint IS DISTINCT FROM OLD.fingerprint
    OR NEW.bank_reference IS DISTINCT FROM OLD.bank_reference
    OR NEW.raw_description IS DISTINCT FROM OLD.raw_description
    OR NEW.counterparty_name IS DISTINCT FROM OLD.counterparty_name
    OR NEW.counterparty_iban IS DISTINCT FROM OLD.counterparty_iban
    OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
    OR NEW.bundled_details IS DISTINCT FROM OLD.bundled_details
  ) THEN
    RAISE EXCEPTION 'The bank fields of an imported Transaction cannot change'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'transaction_bank_fields_immutable';
  END IF;
  RETURN NEW;
END;
$$;
DROP TABLE import_link;
ALTER TABLE import DROP COLUMN linked_count;
