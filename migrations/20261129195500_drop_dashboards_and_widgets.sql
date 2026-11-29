-- Up Migration

-- Dashboards and Widgets are removed (ADR-0023): Analytics is the only report page. Their
-- History goes with them, since it could only describe, and undo onto, rows that no longer
-- exist; a Batch summary is dropped once its Batch has no entries left. History is
-- append-only, so its guard is lifted for this one delete only.
CREATE TEMPORARY TABLE removed_batch ON COMMIT DROP AS
  SELECT DISTINCT batch_id AS id FROM history_entry WHERE entity_type IN ('widget', 'dashboard');

ALTER TABLE history_entry DISABLE TRIGGER history_entry_append_only;
DELETE FROM history_entry WHERE entity_type IN ('widget', 'dashboard');
ALTER TABLE history_entry ENABLE TRIGGER history_entry_append_only;

DELETE FROM history_batch b
USING removed_batch r
WHERE b.id = r.id
  AND NOT EXISTS (SELECT 1 FROM history_entry e WHERE e.batch_id = b.id);

DROP TABLE widget;
DROP TABLE dashboard;

-- Down Migration

-- The empty tables only: the Dashboards, Widgets and their History are not restored.
CREATE TABLE dashboard (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT dashboard_name_check CHECK (length(btrim(name)) > 0),
  sort integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE widget (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CONSTRAINT widget_name_check CHECK (length(btrim(name)) > 0),
  query jsonb NOT NULL,
  visualisation text NOT NULL DEFAULT 'table' CONSTRAINT widget_visualisation_check
    CHECK (visualisation IN ('table', 'line', 'stacked_bar', 'donut', 'number')),
  layout jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  dashboard_id uuid CONSTRAINT widget_dashboard_fk REFERENCES dashboard (id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'query' CONSTRAINT widget_source_check
    CHECK (source IN ('query', 'account_balances'))
);

CREATE INDEX widget_dashboard ON widget (dashboard_id);
