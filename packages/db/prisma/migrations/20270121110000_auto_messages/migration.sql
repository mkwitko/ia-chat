-- H-212: own texts of the automatic messages inside the 24 h window ({ kind: text }), validated by
-- Zod in the API; an empty object means every message uses the default text.
ALTER TABLE "tenants" ADD COLUMN "auto_messages" JSONB NOT NULL DEFAULT '{}';
