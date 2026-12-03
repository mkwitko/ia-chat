-- H-79: answer quality. The professional's corrections become answers, "Resposta errada" ratings,
-- and the weekly review of answers by the judge model (operator switch, off by default).

-- CreateEnum
CREATE TYPE "FailureKind" AS ENUM ('invented_fact', 'wrong_price_or_time', 'missed_handoff', 'missed_urgency', 'clinical_advice', 'tone_off', 'too_long', 'asked_too_much', 'ignored_question', 'wrong_tool', 'privacy_leak');

-- AlterEnum
ALTER TYPE "KnowledgeSource" ADD VALUE 'correction';

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "quality_review_enabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "answer_ratings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "reason" "FailureKind" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answer_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quality_reviews" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "week_start" DATE NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "failures" "FailureKind"[] DEFAULT ARRAY[]::"FailureKind"[],
    "neurons" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quality_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "answer_ratings_tenant_id_message_id_key" ON "answer_ratings"("tenant_id", "message_id");

-- CreateIndex
CREATE UNIQUE INDEX "quality_reviews_tenant_id_week_start_conversation_id_key" ON "quality_reviews"("tenant_id", "week_start", "conversation_id");

-- AddForeignKey
ALTER TABLE "answer_ratings" ADD CONSTRAINT "answer_ratings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (NOT VALID where it points at conversations: the table is new and empty, and
-- validating would read conversations under its forced RLS; row inserts are still checked)
ALTER TABLE "answer_ratings" ADD CONSTRAINT "answer_ratings_tenant_id_conversation_id_fkey" FOREIGN KEY ("tenant_id", "conversation_id") REFERENCES "conversations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- AddForeignKey
ALTER TABLE "quality_reviews" ADD CONSTRAINT "quality_reviews_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (NOT VALID where it points at conversations: the table is new and empty, and
-- validating would read conversations under its forced RLS; row inserts are still checked)
ALTER TABLE "quality_reviews" ADD CONSTRAINT "quality_reviews_tenant_id_conversation_id_fkey" FOREIGN KEY ("tenant_id", "conversation_id") REFERENCES "conversations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- Hand-written: the weekly cap is per tenant, so the Neurons of one review stay small and positive.
alter table "quality_reviews" add constraint quality_reviews_neurons_range
  check (neurons >= 0 and neurons <= 100000);

-- Hand-written: RLS (RN-01).
alter table "answer_ratings" enable row level security;
alter table "answer_ratings" force row level security;
create policy tenant_isolation on "answer_ratings"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table "quality_reviews" enable row level security;
alter table "quality_reviews" force row level security;
create policy tenant_isolation on "quality_reviews"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
