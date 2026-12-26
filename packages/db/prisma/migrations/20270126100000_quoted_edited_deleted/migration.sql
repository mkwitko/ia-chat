-- H-271: what WhatsApp says about a message besides its text. The message it answers (the
-- provider's id, resolved when the context is read), a corrected text, and one its author deleted.
alter table "messages" add column "quoted_provider_id" text;
alter table "messages" add column "edited" boolean not null default false;
alter table "messages" add column "deleted_at" timestamptz;
