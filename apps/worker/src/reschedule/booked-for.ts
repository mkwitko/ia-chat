import { words } from '@app/core';
import { attendeeName } from '../agent/attendee.ts';
import type { HealthGuard } from '../agent/health-guard.ts';
import type { ChatLine } from './decide.ts';

// H-275: the visit agreed in the chat is for someone else ("é para meu companheiro" / "Qual o
// nome dele?" / "Henrique"). The model names them; the code only keeps a name written in the
// conversation that is not the contact's own and that passes the health check (H-155).

interface Asked {
  name: string | null;
  /** The contact's name on file. */
  writer: string | null;
  lines: readonly ChatLine[];
  /** Absent: no way to check the name, so none is stored. */
  health: HealthGuard | undefined;
}

export async function bookedFor({
  name,
  writer,
  lines,
  health,
}: Asked): Promise<string | undefined> {
  const asked = words(name ?? '');
  if (!name || !health || asked.length === 0) return undefined;
  const said = new Set(lines.flatMap((line) => words(line.text)));
  const own = new Set(words(writer ?? ''));
  if (!asked.every((word) => said.has(word)) || asked.every((word) => own.has(word)))
    return undefined;
  return attendeeName({ health }, { name, writer: writer ?? undefined });
}
