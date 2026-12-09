// Pure parser of the WhatsApp "Exportar conversa" .txt (Android and iPhone, pt-BR dates). Browser
// safe: no Node APIs. Message text is kept only in memory by the caller and never leaves the page.

export interface ChatMessage {
  /** Wall-clock time of the phone, read as UTC so the result does not depend on the viewer's zone. */
  at: number;
  author: string;
  text: string;
}

// Android: "12/03/2024 14:35 - Ana: oi"; iPhone: "[12/03/2024 14:35:10] Ana: oi". Both may carry a
// comma after the date and an invisible left-to-right mark at the start.
const HEADER =
  /^[‎‏]*\[?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),? (\d{1,2}):(\d{2})(?::\d{2})?(?:\]| -)? ?(.*)$/;
const AUTHOR_SEPARATOR = ': ';
const TWO_DIGIT_YEAR_BASE = 2000;
const FULL_YEAR_DIGITS = 4;
const INVISIBLE_MARKS = /[‎‏]/g;

interface Header {
  at: number;
  rest: string;
}

function readHeader(line: string): Header | null {
  const match = HEADER.exec(line);
  if (!match) return null;
  const [, day = '', month = '', year = '', hour = '', minute = '', rest = ''] = match;
  const fullYear =
    year.length === FULL_YEAR_DIGITS ? Number(year) : TWO_DIGIT_YEAR_BASE + Number(year);
  const at = Date.UTC(fullYear, Number(month) - 1, Number(day), Number(hour), Number(minute));
  return { at, rest };
}

/** Lines of the file that carry a new message start with a date; the others continue the last one. */
export function parseChatExport(content: string): ChatMessage[] {
  const messages: ChatMessage[] = [];
  let current: ChatMessage | null = null;
  for (const line of content.split(/\r?\n/)) {
    const header = readHeader(line);
    if (!header) {
      if (current) current.text += `\n${line}`;
      continue;
    }
    const split = header.rest.indexOf(AUTHOR_SEPARATOR);
    // No "Author: " means a system line (encryption notice, someone joined...): ignored.
    current =
      split < 0
        ? null
        : {
            at: header.at,
            author: header.rest.slice(0, split).replace(INVISIBLE_MARKS, '').trim(),
            text: header.rest.slice(split + AUTHOR_SEPARATOR.length),
          };
    if (current) messages.push(current);
  }
  return messages;
}

/** Names that wrote at least one message, most active first (the "Qual desses nomes é você?" list). */
export function detectAuthors(messages: readonly ChatMessage[]): string[] {
  const counts = new Map<string, number>();
  for (const { author } of messages) counts.set(author, (counts.get(author) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}
