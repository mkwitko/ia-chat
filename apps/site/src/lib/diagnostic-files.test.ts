import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HOURS, diagnose } from '@app/core';
import { loadChats, readChatText, ZIP_WITHOUT_CHAT } from './diagnostic-files.ts';

const CHAT = `11/03/2024 09:05 - Ana Teste: Oi, tem horário amanhã?
11/03/2024 09:10 - Dra. Bia: Tenho às 15h
11/03/2024 20:00 - Ana Teste: Obrigada`;

/** One-entry zip with a central directory, as WhatsApp's "Exportar conversa" with media makes. */
function zipOf(name: string, text: string, method: 0 | 8): File {
  const raw = Buffer.from(text);
  const data = method === 8 ? deflateRawSync(raw) : raw;
  const nameBytes = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(method, 10);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt32LE(raw.length, 24);
  entry.writeUInt16LE(nameBytes.length, 28);
  const localPart = Buffer.concat([local, nameBytes, data]);
  const central = Buffer.concat([entry, nameBytes]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(localPart.length, 16);
  return new File([Buffer.concat([localPart, central, end])], 'conversa.zip');
}

const networkCalls: string[] = [];
const spy = (name: string) =>
  vi.fn(() => {
    networkCalls.push(name);
    throw new Error(`network used: ${name}`);
  });

afterEach(() => {
  vi.unstubAllGlobals();
  networkCalls.length = 0;
});

describe('reading the picked files', () => {
  it('reads a .txt and both kinds of .zip', async () => {
    expect(await readChatText(new File([CHAT], 'a.txt'))).toBe(CHAT);
    expect(await readChatText(zipOf('_chat.txt', CHAT, 8))).toBe(CHAT);
    expect(await readChatText(zipOf('_chat.txt', CHAT, 0))).toBe(CHAT);
  });

  it('refuses a zip without a text file', async () => {
    await expect(readChatText(zipOf('foto.jpg', 'x', 0))).rejects.toThrow(ZIP_WITHOUT_CHAT);
  });
});

describe('privacy: processing a file makes no network request', () => {
  it('loads and analyses without fetch, XHR, WebSocket, sendBeacon or EventSource', async () => {
    vi.stubGlobal('fetch', spy('fetch'));
    vi.stubGlobal('XMLHttpRequest', spy('XMLHttpRequest'));
    vi.stubGlobal('WebSocket', spy('WebSocket'));
    vi.stubGlobal('EventSource', spy('EventSource'));
    vi.stubGlobal('navigator', { sendBeacon: spy('sendBeacon') });
    const loaded = await loadChats([new File([CHAT], 'a.txt'), zipOf('_chat.txt', CHAT, 8)]);
    const result = diagnose({
      conversations: loaded.conversations,
      owner: 'Dra. Bia',
      hours: DEFAULT_HOURS,
    });
    expect(result?.clientMessages).toBe(4);
    expect(networkCalls).toEqual([]);
  });

  it('keeps the page script free of any network or storage call', () => {
    const source = ['../scripts/diagnostic.ts', './diagnostic-files.ts', './diagnostic-view.ts']
      .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'))
      .join('\n');
    expect(source).not.toMatch(
      /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie/,
    );
  });
});
