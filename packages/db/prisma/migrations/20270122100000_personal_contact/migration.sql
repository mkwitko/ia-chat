-- H-221 (owner, 21/12/2026): a contact the professional marks as personal (a friend, family, a
-- company's bot): the assistant never answers it, in this or any later conversation.
ALTER TABLE "contacts" ADD COLUMN "personal" BOOLEAN NOT NULL DEFAULT false;
