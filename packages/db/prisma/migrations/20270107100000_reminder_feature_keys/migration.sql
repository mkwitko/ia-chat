-- H-104 to H-106: three new Recursos keys and the ledger kinds of the return alert and the extra
-- reminder. Own migration: a new enum value cannot be used in the transaction that adds it.
ALTER TYPE "FeatureKey" ADD VALUE 'return_alert';
ALTER TYPE "FeatureKey" ADD VALUE 'no_show_risk_reminder';
ALTER TYPE "FeatureKey" ADD VALUE 'reminder_buttons';
ALTER TYPE "ScheduledMessageKind" ADD VALUE 'return_alert';
ALTER TYPE "ScheduledMessageKind" ADD VALUE 'risk_reminder';
