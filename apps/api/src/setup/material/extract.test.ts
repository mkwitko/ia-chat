import { MATERIAL_MAX_FILE_BYTES } from '@app/core';
import { KnowledgeDocumentKind } from '@app/db';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { extractFile, MaterialError } from './extract.ts';

// H-78: text out of PDF, DOCX and TXT, and the pt-BR error cases the panel explains.

const FAQ =
  'Perguntas frequentes. Temos estacionamento conveniado na rua de trás. A primeira sessão inclui uma conversa.';

/** A one-entry deflated ZIP, as Word writes it (fictitious content). */
function zipOf(name: string, content: string): Buffer {
  const data = deflateRawSync(Buffer.from(content));
  const size = Buffer.byteLength(content);
  const fileName = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(size, 22);
  local.writeUInt16LE(fileName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(size, 24);
  central.writeUInt16LE(fileName.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = local.length + fileName.length + data.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + fileName.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, fileName, data, central, fileName, eocd]);
}

/** A one-page PDF; with `text` empty it is what a scan looks like to us (no text layer). */
function pdfOf(text: string): Buffer {
  const stream = text ? `BT /F1 12 Tf 72 720 Td (${text}) Tj ET` : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const at = body.length;
    body += `${String(index + 1)} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const xref = body.length;
  const rows = offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
  body += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n${rows}`;
  body += `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF`;
  return Buffer.from(body, 'latin1');
}

describe('material extraction (H-78)', () => {
  it('reads a .txt and a .md as they are', async () => {
    const result = await extractFile('faq.md', Buffer.from(FAQ));
    expect(result).toEqual({
      ok: true,
      kind: KnowledgeDocumentKind.text,
      text: FAQ,
      sizeBytes: Buffer.byteLength(FAQ),
    });
  });

  it('reads the paragraphs of a .docx', async () => {
    const xml = `<w:document><w:body><w:p><w:r><w:t>Perguntas frequentes &amp; respostas</w:t></w:r></w:p><w:p><w:r><w:t>${FAQ}</w:t></w:r></w:p></w:body></w:document>`;
    const result = await extractFile('faq.docx', zipOf('word/document.xml', xml));
    expect(result).toMatchObject({ ok: true, kind: KnowledgeDocumentKind.docx });
    expect(result.ok && result.text).toBe(`Perguntas frequentes & respostas\n\n${FAQ}`);
  });

  it('reads the text of a PDF', async () => {
    const result = await extractFile('faq.pdf', pdfOf(FAQ));
    expect(result).toMatchObject({ ok: true, kind: KnowledgeDocumentKind.pdf });
    expect(result.ok && result.text).toContain('estacionamento conveniado');
  });

  it('says a scanned PDF has no text', async () => {
    expect(await extractFile('scan.pdf', pdfOf(''))).toEqual({
      ok: false,
      error: MaterialError.noText,
    });
  });

  it('refuses a file too big, an unknown type and a renamed file', async () => {
    const big = Buffer.alloc(MATERIAL_MAX_FILE_BYTES + 1);
    expect(await extractFile('a.txt', big)).toMatchObject({ error: MaterialError.tooBig });
    expect(await extractFile('a.xlsx', Buffer.from(FAQ))).toMatchObject({
      error: MaterialError.unsupported,
    });
    expect(await extractFile('a.pdf', Buffer.from(FAQ))).toMatchObject({
      error: MaterialError.unsupported,
    });
    expect(await extractFile('a.docx', Buffer.from(`PK${FAQ}`))).toMatchObject({
      error: MaterialError.unsupported,
    });
  });

  it('refuses text that looks like patient records', async () => {
    const records = `${FAQ}\nPaciente: Fulano de Tal, CPF 123.456.789-00`;
    expect(await extractFile('lista.txt', Buffer.from(records))).toMatchObject({
      error: MaterialError.patientData,
    });
  });
});
