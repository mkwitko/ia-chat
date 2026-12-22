-- H-227 (owner, 22/12/2026): the professional reschedules in the chat ("vem 9 então") and the
-- appointment moves by itself; each move is recorded so the panel can show it and undo it.

-- CreateEnum
CREATE TYPE "ChatRescheduleOutcome" AS ENUM ('moved', 'failed', 'undone');

-- CreateTable
CREATE TABLE "chat_reschedules" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "from_appointment_id" UUID NOT NULL,
    "to_appointment_id" UUID,
    "from_starts_at" TIMESTAMPTZ NOT NULL,
    "to_starts_at" TIMESTAMPTZ NOT NULL,
    "outcome" "ChatRescheduleOutcome" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_reschedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chat_reschedules_tenant_id_conversation_id_created_at_idx" ON "chat_reschedules"("tenant_id", "conversation_id", "created_at");

-- AddForeignKey
ALTER TABLE "chat_reschedules" ADD CONSTRAINT "chat_reschedules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RN-01: tenant isolation.
alter table "chat_reschedules" enable row level security;
alter table "chat_reschedules" force row level security;
create policy tenant_isolation on "chat_reschedules"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "chat_reschedules" from app_runtime;
