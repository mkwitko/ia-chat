-- H-175, H-176: self-diagnosis findings and the tool-call outcomes they are computed from.

-- CreateEnum
CREATE TYPE "DiagnosisKind" AS ENUM ('tool_errors', 'handoff_spike', 'send_failures', 'calendar_errors', 'slow_replies', 'stuck_conversations', 'calendar_divergence');

-- CreateEnum
CREATE TYPE "DiagnosisSeverity" AS ENUM ('warning', 'critical');

-- CreateEnum
CREATE TYPE "ToolOutcome" AS ENUM ('ok', 'refused', 'failed');

-- CreateTable
CREATE TABLE "diagnoses" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "kind" "DiagnosisKind" NOT NULL,
    "subject" TEXT NOT NULL DEFAULT '',
    "severity" "DiagnosisSeverity" NOT NULL,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "first_seen_at" TIMESTAMPTZ NOT NULL,
    "last_seen_at" TIMESTAMPTZ NOT NULL,
    "resolved_at" TIMESTAMPTZ,
    "notified_at" TIMESTAMPTZ,

    CONSTRAINT "diagnoses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tool_calls" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "tool" TEXT NOT NULL,
    "outcome" "ToolOutcome" NOT NULL,
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tool_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "diagnoses_tenant_id_resolved_at_idx" ON "diagnoses"("tenant_id", "resolved_at");

-- CreateIndex
CREATE INDEX "tool_calls_tenant_id_created_at_idx" ON "tool_calls"("tenant_id", "created_at");

-- Hand-written: one active finding per tenant, kind and subject (a repeated run updates it).
CREATE UNIQUE INDEX "diagnoses_active_key" ON "diagnoses"("tenant_id", "kind", "subject") WHERE "resolved_at" IS NULL;

-- AddForeignKey
ALTER TABLE "diagnoses" ADD CONSTRAINT "diagnoses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_calls" ADD CONSTRAINT "tool_calls_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RN-01: tenant isolation.
alter table "diagnoses" enable row level security;
alter table "diagnoses" force row level security;
create policy tenant_isolation on "diagnoses"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "diagnoses" from app_runtime;

alter table "tool_calls" enable row level security;
alter table "tool_calls" force row level security;
create policy tenant_isolation on "tool_calls"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "tool_calls" from app_runtime;

-- RN-35, H-175: how many findings are active, kept on the tenant row (a platform table) so the
-- operator's read-only list reaches only the tenants that have one, without crossing RLS.
ALTER TABLE "tenants" ADD COLUMN "active_diagnoses" INTEGER NOT NULL DEFAULT 0;
