-- JOR-05 (H-130): the ledger kind of contextual recovery. Its own migration: a new enum value
-- cannot be used in the transaction that adds it (the CHECK comes in the next one).

-- AlterEnum
ALTER TYPE "ScheduledMessageKind" ADD VALUE 'recovery';
