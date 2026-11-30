-- H-53: CPF and birth date the professional accepted from a document image (field by field).

-- AlterTable
ALTER TABLE "contacts" ADD COLUMN     "birth_date" DATE,
ADD COLUMN     "document" TEXT;
