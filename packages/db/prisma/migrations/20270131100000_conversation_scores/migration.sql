-- H-299 (owner, 30/12/2026): a daily score for every conversation the assistant answered. Only the
-- score and the kinds of problem; never the text. Operator area only.

-- CreateEnum
CREATE TYPE "ConversationProblem" AS ENUM ('ignored', 'repeated', 'misunderstood', 'upset');

-- CreateTable
CREATE TABLE "conversation_scores" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "score" SMALLINT NOT NULL,
    "problems" "ConversationProblem"[] DEFAULT ARRAY[]::"ConversationProblem"[],
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_scores_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conversation_scores_score_check" CHECK ("score" BETWEEN 0 AND 10)
);

-- CreateIndex
CREATE UNIQUE INDEX "conversation_scores_tenant_id_day_conversation_id_key" ON "conversation_scores"("tenant_id", "day", "conversation_id");

-- AddForeignKey
ALTER TABLE "conversation_scores" ADD CONSTRAINT "conversation_scores_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (NOT VALID: the table is new and empty, and validating would read conversations
-- under its forced RLS; row inserts are still checked)
ALTER TABLE "conversation_scores" ADD CONSTRAINT "conversation_scores_tenant_id_conversation_id_fkey" FOREIGN KEY ("tenant_id", "conversation_id") REFERENCES "conversations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- RN-01: tenant isolation.
alter table "conversation_scores" enable row level security;
alter table "conversation_scores" force row level security;
create policy tenant_isolation on "conversation_scores"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "conversation_scores" from app_runtime;
