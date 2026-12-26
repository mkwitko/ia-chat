-- H-265 (owner, 26/12/2026): a visit agreed in the chat by someone with none booked is created by
-- itself. The row then has no appointment it came from.
alter table "chat_reschedules" alter column "from_appointment_id" drop not null;
alter table "chat_reschedules" alter column "from_starts_at" drop not null;
