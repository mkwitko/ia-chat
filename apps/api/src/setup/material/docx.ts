import { inflateRawSync } from 'node:zlib';

// H-78: the text of a .docx without a dependency. A .docx is a ZIP; the body is word/document.xml.
// Only what Word writes is supported: stored or deflated entries, no ZIP64, no encryption.

const EOCD_SIGNATURE = 0x06_05_4b_50;
const CENTRAL_SIGNATURE = 0x02_01_4b_50;
const LOCAL_SIGNATURE = 0x04_03_4b_50;
const EOCD_MIN = 22;
const EOCD_SEARCH = 65_557; // 22-byte record plus the longest ZIP comment
// Byte offsets of the ZIP records (APPNOTE 4.3.7, 4.3.12, 4.3.16).
const Eocd = { count: 10, centralOffset: 16 } as const;
const Central = {
  method: 10,
  compressedSize: 20,
  nameLength: 28,
  extraLength: 30,
  commentLength: 32,
  localOffset: 42,
  name: 46,
} as const;
const Local = { nameLength: 26, extraLength: 28, data: 30 } as const;
const STORED = 0;
const DEFLATED = 8;
const BODY = 'word/document.xml';
/** A zip bomb stops here: no real document body is this large. */
const MAX_XML_BYTES = 20_971_520; // 20 MB

export const DOCX_UNREADABLE = 'docx_unreadable';

interface Entry {
  method: number;
  compressedSize: number;
  localOffset: number;
}

function centralEntry(zip: Buffer, name: string): Entry | undefined {
  const floor = Math.max(0, zip.length - EOCD_SEARCH);
  let eocd = zip.length - EOCD_MIN;
  while (eocd >= floor && zip.readUInt32LE(eocd) !== EOCD_SIGNATURE) eocd -= 1;
  if (eocd < floor) return undefined;
  const count = zip.readUInt16LE(eocd + Eocd.count);
  let at = zip.readUInt32LE(eocd + Eocd.centralOffset);
  for (let index = 0; index < count && zip.readUInt32LE(at) === CENTRAL_SIGNATURE; index += 1) {
    const nameLength = zip.readUInt16LE(at + Central.nameLength);
    const nameStart = at + Central.name;
    if (zip.toString('utf8', nameStart, nameStart + nameLength) === name)
      return {
        method: zip.readUInt16LE(at + Central.method),
        compressedSize: zip.readUInt32LE(at + Central.compressedSize),
        localOffset: zip.readUInt32LE(at + Central.localOffset),
      };
    const extra = zip.readUInt16LE(at + Central.extraLength);
    at = nameStart + nameLength + extra + zip.readUInt16LE(at + Central.commentLength);
  }
  return undefined;
}

function entryBytes(zip: Buffer, entry: Entry): Buffer {
  const at = entry.localOffset;
  if (zip.readUInt32LE(at) !== LOCAL_SIGNATURE) throw new Error(DOCX_UNREADABLE);
  const names = zip.readUInt16LE(at + Local.nameLength) + zip.readUInt16LE(at + Local.extraLength);
  const start = at + Local.data + names;
  const data = zip.subarray(start, start + entry.compressedSize);
  if (entry.method === STORED) return data;
  if (entry.method === DEFLATED) return inflateRawSync(data, { maxOutputLength: MAX_XML_BYTES });
  throw new Error(DOCX_UNREADABLE);
}

const PARAGRAPH_END = /<\/w:p>/g;
const BREAK = /<w:(?:tab|br)\/>/g;
const TAGS = /<[^<>]{0,4000}>/g;
const ENTITY = /&(amp|lt|gt|quot|apos);/g;
const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function documentXmlText(xml: string): string {
  return xml
    .replace(PARAGRAPH_END, '\n\n')
    .replace(BREAK, ' ')
    .replace(TAGS, '')
    .replace(ENTITY, (_, name: string) => ENTITIES[name] ?? '');
}

/** The body text of a .docx; throws DOCX_UNREADABLE when it is not one. */
export function docxText(zip: Buffer): string {
  try {
    const entry = centralEntry(zip, BODY);
    if (!entry) throw new Error(DOCX_UNREADABLE);
    return documentXmlText(entryBytes(zip, entry).toString('utf8'));
  } catch {
    throw new Error(DOCX_UNREADABLE);
  }
}
