-- JOR-02 (H-126): the patient's journey. Events carry ids and enums only (never text); the stage
-- snapshot lives on the conversation, written in the same transaction as the event.

CREATE TYPE "JourneyStage" AS ENUM ('new_contact', 'interest', 'service_clarified', 'slots_offered', 'booking_started', 'booked', 'confirmed', 'attended', 'follow_up');

CREATE TYPE "JourneyEventKind" AS ENUM ('patient_message', 'price_asked', 'slots_offered', 'booking_started', 'booked', 'confirmed', 'attended', 'no_show', 'cancelled', 'follow_up_due');

CREATE TYPE "JourneySource" AS ENUM ('patient', 'assistant', 'professional', 'system');

ALTER TABLE "conversations" ADD COLUMN "journey_stage" "JourneyStage",
ADD COLUMN "journey_stage_at" TIMESTAMPTZ;

CREATE TABLE "journey_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "conversation_id" UUID,
    "kind" "JourneyEventKind" NOT NULL,
    "service_id" UUID,
    "ref_id" UUID,
    "source" "JourneySource" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journey_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "journey_events_tenant_id_contact_id_created_at_idx" ON "journey_events"("tenant_id", "contact_id", "created_at");

ALTER TABLE "journey_events" ADD CONSTRAINT "journey_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The checks read the parents, which force RLS: lifted for the statements only.
alter table "contacts" no force row level security;
alter table "conversations" no force row level security;
ALTER TABLE "journey_events" ADD CONSTRAINT "journey_events_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "journey_events" ADD CONSTRAINT "journey_events_tenant_id_conversation_id_fkey" FOREIGN KEY ("tenant_id", "conversation_id") REFERENCES "conversations"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
alter table "contacts" force row level security;
alter table "conversations" force row level security;

-- Hand-written: RLS (RN-01).
alter table "journey_events" enable row level security;
alter table "journey_events" force row level security;
create policy tenant_isolation on "journey_events"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
