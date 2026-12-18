-- Owner, 19/12/2026: "lembrar de voltar" is one interval for the business (Mensagens automáticas),
-- no longer per service. The shortest interval already set on a service becomes the business one.

ALTER TABLE "tenants"
  ADD COLUMN "return_after_days" INTEGER NOT NULL DEFAULT 30,
  ADD CONSTRAINT "tenants_return_after_days_check" CHECK ("return_after_days" BETWEEN 7 AND 365);

-- services forces RLS, which the migrator also obeys: lifted around the data move.
ALTER TABLE "services" NO FORCE ROW LEVEL SECURITY;

UPDATE "tenants" t
   SET "return_after_days" = s.days
  FROM (SELECT tenant_id, min(return_after_days) AS days
          FROM "services" WHERE return_after_days IS NOT NULL GROUP BY tenant_id) s
 WHERE s.tenant_id = t.id;

UPDATE "services" SET "return_after_days" = NULL WHERE "return_after_days" IS NOT NULL;

ALTER TABLE "services" FORCE ROW LEVEL SECURITY;
