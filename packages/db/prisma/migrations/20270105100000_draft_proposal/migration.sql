-- H-84: a draft in approve mode carries the action it proposes; the approval runs it.
ALTER TABLE "turns" ADD COLUMN "proposal" JSONB;
