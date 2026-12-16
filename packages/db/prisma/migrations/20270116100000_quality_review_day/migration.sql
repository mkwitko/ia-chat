-- H-79: the quality review becomes daily (owner decision, 15/12/2026): one row per conversation per
-- reviewed local day. Pure rename: the existing rows keep their date and the unique index.
ALTER TABLE quality_reviews RENAME COLUMN week_start TO review_day;
ALTER INDEX quality_reviews_tenant_id_week_start_conversation_id_key
  RENAME TO quality_reviews_tenant_id_review_day_conversation_id_key;
