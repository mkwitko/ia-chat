-- H-74: the owner's "Roteiro de atendimento", one row per tenant.

-- CreateTable
CREATE TABLE "assistant_playbooks" (
    "tenant_id" UUID NOT NULL,
    "steps" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_playbooks_pkey" PRIMARY KEY ("tenant_id")
);

-- AddForeignKey
ALTER TABLE "assistant_playbooks" ADD CONSTRAINT "assistant_playbooks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: a list of at most 8 steps (the API validates each one).
alter table "assistant_playbooks" add constraint assistant_playbooks_steps_array
  check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 8);

-- Hand-written: RLS (RN-01).
alter table "assistant_playbooks" enable row level security;
alter table "assistant_playbooks" force row level security;
create policy tenant_isolation on "assistant_playbooks"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
