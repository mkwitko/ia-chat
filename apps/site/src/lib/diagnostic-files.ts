import { detectAuthors, parseChatExport, type Conversation } from '@app/core';

// Reads the picked files in the browser only: File -> text -> messages, all in memory. Nothing here
// touches the network (see diagnostic-files.test.ts).

const ZIP_EXTENSION = '.zip';
const TEXT_EXTENSION = '.txt';
const SIG_END = 0x06054b50;
const SIG_ENTRY = 0x02014b50;
const END_RECORD_MIN = 22;
const STORED = 0;
const DEFLATED = 8;
const DEFLATE_FORMAT = 'deflate-raw';
const ENTRY_HEADER = 46;
const LOCAL_HEADER = 30;
/** Field offsets inside the zip central directory entry and local header. */
const At = {
  endDirectory: 16,
  method: 10,
  size: 20,
  nameLength: 28,
  extraLength: 30,
  commentLength: 32,
  localOffset: 42,
  localNameLength: 26,
  localExtraLength: 28,
} as const;

export const ZIP_WITHOUT_CHAT = 'O .zip não tem o arquivo de texto da conversa.';

interface ZipEntry {
  name: string;
  method: number;
  size: number;
  localOffset: number;
}

function findEnd(view: DataView): number {
  let end = view.byteLength - END_RECORD_MIN;
  while (end >= 0 && view.getUint32(end, true) !== SIG_END) end -= 1;
  return end;
}

/** Entries of the central directory (sizes there are right even when the local header's are 0). */
function listEntries(buffer: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buffer);
  const end = findEnd(view);
  const entries: ZipEntry[] = [];
  let at = end < 0 ? buffer.byteLength : view.getUint32(end + At.endDirectory, true);
  while (at + ENTRY_HEADER <= buffer.byteLength && view.getUint32(at, true) === SIG_ENTRY) {
    const nameLength = view.getUint16(at + At.nameLength, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + ENTRY_HEADER, nameLength));
    entries.push({
      name,
      method: view.getUint16(at + At.method, true),
      size: view.getUint32(at + At.size, true),
      localOffset: view.getUint32(at + At.localOffset, true),
    });
    const extra = view.getUint16(at + At.extraLength, true);
    const comment = view.getUint16(at + At.commentLength, true);
    at += ENTRY_HEADER + nameLength + extra + comment;
  }
  return entries;
}

async function inflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(DEFLATE_FORMAT));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function entryText(buffer: ArrayBuffer, entry: ZipEntry): Promise<string> {
  const view = new DataView(buffer);
  const local = entry.localOffset;
  const start =
    local +
    LOCAL_HEADER +
    view.getUint16(local + At.localNameLength, true) +
    view.getUint16(local + At.localExtraLength, true);
  const data = new Uint8Array(buffer, start, entry.size);
  const text = new TextDecoder();
  if (entry.method === STORED) return text.decode(data);
  if (entry.method === DEFLATED) return text.decode(await inflate(data));
  throw new Error(ZIP_WITHOUT_CHAT);
}

/** Text of the first .txt inside a zip ("_chat.txt" on iPhone, "Conversa do WhatsApp com X.txt"). */
async function textFromZip(buffer: ArrayBuffer): Promise<string> {
  const entry = listEntries(buffer).find((item) =>
    item.name.toLowerCase().endsWith(TEXT_EXTENSION),
  );
  if (!entry) throw new Error(ZIP_WITHOUT_CHAT);
  return entryText(buffer, entry);
}

export async function readChatText(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith(ZIP_EXTENSION)) return textFromZip(await file.arrayBuffer());
  return file.text();
}

export interface LoadedChats {
  conversations: Conversation[];
  /** Every name seen across the files, most active first. */
  names: string[];
}

export async function loadChats(files: readonly File[]): Promise<LoadedChats> {
  const conversations: Conversation[] = [];
  for (const file of files) {
    conversations.push({ messages: parseChatExport(await readChatText(file)) });
  }
  return { conversations, names: detectAuthors(conversations.flatMap((c) => c.messages)) };
}
