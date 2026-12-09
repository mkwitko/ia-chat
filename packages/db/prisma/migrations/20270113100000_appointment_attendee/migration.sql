-- H-155: the name of the person attended when it is not the contact who writes ("minha mãe Ana").
-- Name only, never health data (it passes the same filter as the contact's name). The table keeps
-- its tenant_id and RLS policy: a column added changes neither.
ALTER TABLE appointments ADD COLUMN attendee_name text;
ALTER TABLE appointments ADD CONSTRAINT appointments_attendee_name_length
  CHECK (attendee_name IS NULL OR char_length(attendee_name) BETWEEN 1 AND 80);
