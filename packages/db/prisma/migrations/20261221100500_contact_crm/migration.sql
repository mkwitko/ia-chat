-- H-58: the owner's own tags and private notes on a client. Same table, same RLS as contacts.

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN "notes" TEXT,
ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
