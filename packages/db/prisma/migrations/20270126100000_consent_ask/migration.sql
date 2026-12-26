-- H-269: the single question asking whether return messages may be sent. Own migration: a new enum
-- value cannot be used in the transaction that adds it.
ALTER TYPE "ScheduledMessageKind" ADD VALUE 'consent_ask';
