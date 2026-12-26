-- H-253: what explains a slow or expensive reply. Rows from before stay null.
ALTER TABLE "ai_usage"
  ADD COLUMN "cache_write_tokens" INTEGER,
  ADD COLUMN "reasoning_tokens" INTEGER,
  ADD COLUMN "steps" INTEGER,
  ADD COLUMN "latency_ms" INTEGER,
  ADD COLUMN "used_fallback" BOOLEAN;

-- Names of the output checks the reply failed (never its text).
ALTER TABLE "turns" ADD COLUMN "violations" TEXT[] NOT NULL DEFAULT '{}';
