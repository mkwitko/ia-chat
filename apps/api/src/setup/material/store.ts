import { chunkMaterial, MATERIAL_MAX_SOURCES, MATERIAL_MAX_TOTAL_CHARS } from '@app/core';
import type { KnowledgeDocumentKind, Tx } from '@app/db';

// H-78: sources of one tenant (always called inside withTenant, so RLS scopes every query).

export const MATERIAL_FULL = 'material_full';

export const SOURCE_SELECT = {
  id: true,
  name: true,
  kind: true,
  sizeBytes: true,
  chars: true,
  createdAt: true,
  _count: { select: { items: { where: { active: true } } } },
} as const;

interface Row {
  id: string;
  name: string;
  kind: KnowledgeDocumentKind;
  sizeBytes: number;
  chars: number;
  createdAt: Date;
  _count: { items: number };
}

/** The card: name, type, size, date and how many approved questions came from it. */
export function sourceView({ _count, ...row }: Row) {
  return { ...row, questions: _count.items };
}

export async function listSources(tx: Tx) {
  const rows = await tx.knowledgeDocument.findMany({
    orderBy: { createdAt: 'desc' },
    select: SOURCE_SELECT,
  });
  return rows.map(sourceView);
}

export interface NewSource {
  tenantId: string;
  name: string;
  kind: KnowledgeDocumentKind;
  sizeBytes: number;
  text: string;
}

/** The document and its chunks, or MATERIAL_FULL when the tenant is at its source or text cap. */
export async function storeSource(tx: Tx, source: NewSource) {
  const totals = await tx.knowledgeDocument.aggregate({ _count: true, _sum: { chars: true } });
  const used = totals._sum.chars ?? 0;
  if (totals._count >= MATERIAL_MAX_SOURCES || used + source.text.length > MATERIAL_MAX_TOTAL_CHARS)
    return MATERIAL_FULL;
  const { tenantId, name, kind, sizeBytes, text } = source;
  const document = await tx.knowledgeDocument.create({
    data: { tenantId, name, kind, sizeBytes, chars: text.length },
    select: SOURCE_SELECT,
  });
  await tx.knowledgeChunk.createMany({
    data: chunkMaterial(text).map((chunk, position) => ({
      tenantId,
      documentId: document.id,
      position,
      text: chunk,
    })),
  });
  return sourceView(document);
}
