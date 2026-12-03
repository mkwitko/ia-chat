-- H-82: optional e-mail of the contact, asked by the assistant and editable in the panel.
-- contacts already has RLS; a nullable column needs no policy change.
ALTER TABLE "contacts" ADD COLUMN "email" TEXT;
