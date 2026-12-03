-- H-78: the professional's own material (documents, site pages, pasted text) as searchable chunks.

-- CreateEnum
CREATE TYPE "KnowledgeDocumentKind" AS ENUM ('pdf', 'docx', 'text', 'site');

-- AlterTable
ALTER TABLE "knowledge_items" ADD COLUMN     "document_id" UUID;

-- CreateTable
CREATE TABLE "knowledge_documents" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "KnowledgeDocumentKind" NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "chars" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_chunks" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "tenant_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "knowledge_documents_tenant_id_created_at_idx" ON "knowledge_documents"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_documents_tenant_id_id_key" ON "knowledge_documents"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "knowledge_chunks_tenant_id_document_id_position_idx" ON "knowledge_chunks"("tenant_id", "document_id", "position");

-- CreateIndex
CREATE INDEX "knowledge_items_tenant_id_document_id_idx" ON "knowledge_items"("tenant_id", "document_id");

-- AddForeignKey
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_tenant_id_document_id_fkey" FOREIGN KEY ("tenant_id", "document_id") REFERENCES "knowledge_documents"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey. NOT VALID by hand: the column is new (all null) and the validating scan of an
-- RLS-forced table fails outside withTenant; rows written from now on are still checked.
ALTER TABLE "knowledge_items" ADD CONSTRAINT "knowledge_items_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE NOT VALID;

-- Hand-written: full-text search in Portuguese for the per-turn retrieval (packages/agent loadReference).
create index knowledge_chunks_search_idx on "knowledge_chunks" using gin (to_tsvector('portuguese', text));

-- Hand-written: RLS (RN-01).
alter table "knowledge_documents" enable row level security;
alter table "knowledge_documents" force row level security;
create policy tenant_isolation on "knowledge_documents"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
alter table "knowledge_chunks" enable row level security;
alter table "knowledge_chunks" force row level security;
create policy tenant_isolation on "knowledge_chunks"
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());
revoke truncate on table "knowledge_documents" from app_runtime;
revoke truncate on table "knowledge_chunks" from app_runtime;
