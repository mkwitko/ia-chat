-- H-122: per-conversation signals for the reply state, booleans and counters only (never text).
-- `conversations` already has tenant_id and RLS (tenant_isolation); new columns inherit it.

ALTER TABLE "conversations"
  ADD COLUMN "triage_asked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "triage_answered" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "insist_discount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "insist_exception" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "insist_out_of_hours" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "insist_health_advice" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "signals_until" TIMESTAMPTZ,
  ADD CONSTRAINT "conversations_insist_non_negative" CHECK (
    "insist_discount" >= 0 AND "insist_exception" >= 0
    AND "insist_out_of_hours" >= 0 AND "insist_health_advice" >= 0
  );
