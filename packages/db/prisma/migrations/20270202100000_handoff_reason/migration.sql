-- H-306 (owner, 31/12/2026): why the assistant passed the conversation on. A category, never text.

-- CreateEnum
CREATE TYPE "HandoffReason" AS ENUM ('urgency', 'at_the_door', 'asked_person', 'payment', 'insistence', 'health', 'agenda', 'complaint', 'no_answer', 'other_business', 'blocked', 'cost_limit', 'failed', 'other');

-- AlterTable
ALTER TABLE "turns" ADD COLUMN "handoff_reason" "HandoffReason";
