-- Up Migration

-- What a Bulk edit replaced, so it can be undone: each selected Transaction's Payee, Category,
-- locks and Tags (by id, with their source) as they were just before the edit. History keeps
-- readable names only, so it can't put ids back. Rows are written inside the edit's own
-- transaction, deleted when the edit is undone, and pruned after a day by the next Bulk edit.
CREATE TABLE bulk_edit_undo (
  batch_id uuid NOT NULL,
  transaction_id uuid NOT NULL REFERENCES "transaction" (id) ON DELETE CASCADE,
  payee_id uuid,
  category_id uuid,
  locked_fields text[] NOT NULL,
  -- [{ "tagId": uuid, "source": "manual" | "rule" }]
  tags jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (batch_id, transaction_id)
);

CREATE INDEX bulk_edit_undo_created_at ON bulk_edit_undo (created_at);
CREATE INDEX bulk_edit_undo_transaction ON bulk_edit_undo (transaction_id);

-- Down Migration
DROP TABLE bulk_edit_undo;
