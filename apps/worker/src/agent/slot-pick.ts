import { patientTimesIn } from '@app/ai';
import { plain } from './turn-text.ts';

// FID-03 (H-141): "pode ser quinta" with two times offered on Thursday is no choice. The pick is
// clear when the person wrote the hour in this turn or the one before ("15h", "às 3 da tarde", "a das 9"), took
// it from a button or list, named its place ("a primeira", "a última"), or the last reply asked
// about that one time only. High precision: anything unreadable counts as clear.

const PAD = 2;
const NOON = 12;
const ON_THE_HOUR = ':00';
const NOT_FOUND = -1;
// "às 9", "das 9", "pras 9", "9 horas", or a line that is only the hour.
const BARE_HOURS = [/\b(?:as|das|pras) (\d{1,2})(?![\d/h:])/g, /\b(\d{1,2}) ?horas?\b/g];
const HOUR_ALONE = /^(\d{1,2})$/;
const FIRST = /\bprimeir[oa]\b(?! (?:consulta|vez|sessao|avaliacao))/;
const SECOND = /\bsegund[oa] (?:opcao|horario)\b/;
const LAST = /\bultim[oa]\b/;

export interface LocalSlot {
  /** YYYY-MM-DD in the clinic's time zone. */
  day: string;
  /** HH:MM in the clinic's time zone. */
  time: string;
}

export interface PickScene {
  pick: LocalSlot;
  /** The latest offer the person saw, in order. */
  offered: readonly LocalSlot[];
  /** The person's words in this turn and the one before. */
  patientText: string;
  fromButton: boolean;
  /** The times in the last reply before this turn. */
  lastReplyTimes: readonly string[];
}

const hourOf = (hour: number): string => `${String(hour).padStart(PAD, '0')}${ON_THE_HOUR}`;

function bareHours(text: string): string[] {
  const alone = text.split('\n').map((line) => HOUR_ALONE.exec(line.trim()));
  const said = plain(text);
  return [...BARE_HOURS.flatMap((pattern) => [...said.matchAll(pattern)]), ...alone]
    .map((match) => Number(match?.[1]))
    .filter((hour) => hour <= NOON)
    .flatMap((hour) => [hourOf(hour), hourOf(hour + NOON)]);
}

function written(time: string, text: string): boolean {
  return [...patientTimesIn(text), ...bareHours(text)].includes(time);
}

/** "a primeira", "a segunda opção", "a última": the place of the pick in a list the person saw. */
function placeIndex(text: string, size: number): number {
  const said = plain(text);
  if (FIRST.test(said)) return 0;
  if (SECOND.test(said)) return 1;
  return LAST.test(said) ? size - 1 : NOT_FOUND;
}

function byPlace(scene: PickScene, sameDay: readonly string[]): boolean {
  const lists = [sameDay, scene.offered.map((slot) => slot.time)];
  return lists.some(
    (times) => times[placeIndex(scene.patientText, times.length)] === scene.pick.time,
  );
}

/** True when more than one time was offered that day and nothing says which one. */
export function ambiguousPick(scene: PickScene): boolean {
  const { pick, patientText } = scene;
  if (scene.fromButton || !patientText.trim()) return false;
  const sameDay = [
    ...new Set(scene.offered.filter((slot) => slot.day === pick.day).map((slot) => slot.time)),
  ];
  if (sameDay.length <= 1 || !sameDay.includes(pick.time)) return false;
  if (written(pick.time, patientText)) return false;
  const asked = new Set(scene.lastReplyTimes);
  if (asked.size === 1 && asked.has(pick.time)) return false;
  return !byPlace(scene, sameDay);
}
