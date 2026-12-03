-- H-81: the professional's anamnesis questionnaire and the answers sent through the public link.

-- CreateEnum
CREATE TYPE "AnamnesisTrigger" AS ENUM ('after_first_booking', 'link_only');

-- CreateTable
CREATE TABLE "anamnesis_settings" (
    "tenant_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "trigger" "AnamnesisTrigger" NOT NULL DEFAULT 'after_first_booking',
    "questions" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anamnesis_settings_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateTable
CREATE TABLE "anamnesis_forms" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "contact_id" UUID NOT NULL,
    "appointment_id" UUID,
    "secret_hash" TEXT NOT NULL,
    "questions" JSONB NOT NULL,
    "answers" TEXT,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "sent_at" TIMESTAMPTZ,
    "answered_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anamnesis_forms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "anamnesis_forms_secret_hash_key" ON "anamnesis_forms"("secret_hash");

-- CreateIndex
CREATE INDEX "anamnesis_forms_tenant_id_contact_id_idx" ON "anamnesis_forms"("tenant_id", "contact_id");

-- CreateIndex
CREATE INDEX "anamnesis_forms_tenant_id_appointment_id_idx" ON "anamnesis_forms"("tenant_id", "appointment_id");

-- AddForeignKey
ALTER TABLE "anamnesis_settings" ADD CONSTRAINT "anamnesis_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anamnesis_forms" ADD CONSTRAINT "anamnesis_forms_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (the check reads the parents, which force RLS: lifted for the statement only)
alter table "contacts" no force row level security;
alter table "appointments" no force row level security;
ALTER TABLE "anamnesis_forms" ADD CONSTRAINT "anamnesis_forms_tenant_id_contact_id_fkey" FOREIGN KEY ("tenant_id", "contact_id") REFERENCES "contacts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "anamnesis_forms" ADD CONSTRAINT "anamnesis_forms_tenant_id_appointment_id_fkey" FOREIGN KEY ("tenant_id", "appointment_id") REFERENCES "appointments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
alter table "contacts" force row level security;
alter table "appointments" force row level security;

-- Hand-written: a list of at most 12 questions (the API validates each one).
alter table "anamnesis_settings" add constraint anamnesis_settings_questions_array
  check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 12);

-- Hand-written: answers only arrive together with their time.
alter table "anamnesis_forms" add constraint anamnesis_forms_answered
  check ((answers is null) = (answered_at is null));

-- Hand-written: RLS (RN-01).
alter table "anamnesis_settings" enable row level security;
alter table "anamnesis_settings" force row level security;
create policy tenant_isolation on "anamnesis_settings"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table "anamnesis_forms" enable row level security;
alter table "anamnesis_forms" force row level security;
create policy tenant_isolation on "anamnesis_forms"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
