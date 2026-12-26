-- H-241: a reminder the channel could not send is tried again a few times before it fails.
ALTER TABLE "scheduled_messages" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
