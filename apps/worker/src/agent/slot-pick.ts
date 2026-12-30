import { patientTimesIn, SPOKEN_HOURS, timesIn } from '@app/ai';
import { plain } from './turn-text.ts';

// FID-03 (H-141, H-156): "pode ser quinta" with two times offered on Thursday is no choice. A pick
// is clear only when (1) the person wrote the hour in this turn or the one before ("15h", "às 3 da
// tarde", "a das 9"), (2) it came from a button or list, (3) the person named its place in the
// times the last reply listed ("a primeira", "a última"), or (4) the last reply showed that one
// time for the day and the person answered. Anything else is a guess: the tool refuses it.
// What the person saw is the text of the last reply, not the database's latest offer: a second
// consultar_horarios in the turn can leave a single time there while the reply listed two.

const PAD = 2;
const NOON = 12;
const ON_THE_HOUR = ':00';
const HALF_PAST = ':30';
const NOT_FOUND = -1;
// "às 9", "das 9", "pras 10 e meia", "as onze", "9 horas", or a line that is only the hour.
const WORD_HOURS = Object.keys(SPOKEN_HOURS).join('|');
const HOUR = `(\\d{1,2}|${WORD_HOURS})`;
const BARE_HOURS = [
  new RegExp(`\\b(?:as|das|pras) ${HOUR}( e meia)?(?![\\d/h:])`, 'g'),
  new RegExp(`\\b${HOUR}( e meia)? ?horas?\\b`, 'g'),
];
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
  /** The latest offer, in order: tells which day each time listed in the reply belongs to. */
  offered: readonly LocalSlot[];
  /** The person's words in this turn and the one before. */
  patientText: string;
  /** Only this turn's messages: what the person just answered. */
  turnText: string;
  fromButton: boolean;
  /** The replies right before this turn. */
  offer: string;
  /** The times in the replies right before this turn: what the person saw. */
  lastReplyTimes: readonly string[];
  /** Everything the assistant sent before this turn: what the person saw, however far back. */
  replies: readonly string[];
}

const hourOf = (hour: number, half = false): string =>
  `${String(hour).padStart(PAD, '0')}${half ? HALF_PAST : ON_THE_HOUR}`;

function bareHours(text: string): string[] {
  const alone = text.split('\n').flatMap((line) => HOUR_ALONE.exec(line.trim()) ?? []);
  const said = plain(text);
  const spoken = BARE_HOURS.flatMap((pattern) => [...said.matchAll(pattern)]).map(
    ({ 1: word = '', 2: half }) => ({ hour: SPOKEN_HOURS[word] ?? Number(word), half: !!half }),
  );
  return [...spoken, ...alone.map((hour) => ({ hour: Number(hour), half: false }))]
    .filter(({ hour }) => hour <= NOON)
    .flatMap(({ hour, half }) => [hourOf(hour, half), hourOf(hour + NOON, half)]);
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

function byPlace(scene: PickScene): boolean {
  const times = [...new Set(scene.lastReplyTimes)];
  return times[placeIndex(scene.patientText, times.length)] === scene.pick.time;
}

/** The last reply showed this one time for the day, and the person answered it. */
function oneTimeShown(scene: PickScene): boolean {
  const { pick, offered, lastReplyTimes } = scene;
  // A listed time belongs to another day only when the offer says so; unknown counts as this day.
  const elsewhere = (time: string) =>
    offered.some((slot) => slot.time === time && slot.day !== pick.day) &&
    !offered.some((slot) => slot.time === time && slot.day === pick.day);
  const shown = new Set(lastReplyTimes.filter((time) => !elsewhere(time)));
  return shown.size === 1 && shown.has(pick.time) && Boolean(scene.patientText.trim());
}

/** True unless the pick is clear: the person said the hour, tapped it, placed it or agreed to one. */
export function ambiguousPick(scene: PickScene): boolean {
  if (scene.fromButton || written(scene.pick.time, scene.patientText)) return false;
  return !oneTimeShown(scene) && !byPlace(scene);
}

/** H-184: the time was never in a reply the person got (the offer exists only in the database,
 * e.g. the sent text was replaced by a fixed answer). A button pick is a time the person saw. */
export const unseenPick = (scene: PickScene): boolean =>
  scene.replies.length > 0 &&
  !scene.fromButton &&
  !timesIn(scene.replies.join('\n')).includes(scene.pick.time);

// H-203: the latest message decides whether "sim" is an acceptance of the offered time.
// (a) A day restated with no time and no word tied to the offered time ("esse", "marca", "horário",
// "mesmo", "confirmo") only confirms the day: ask which time. A bare "sim" next to a day is the
// same. (b) An explicit waitlist request ("na lista", "lista de espera", "me avisa se abrir") wins over any "sim". Buttons exempt.
const DAY_WORD =
  /\b(?:segunda|terca|quarta|q?u?inta|sexta|sabado|domingo|amanha|hoje|dia \d{1,2}|\d{1,2}\/\d{1,2})\b/;
const TIED_TO_TIME = /\b(?:esse|este|essa|mesmo|horario|marca|marcar|agenda|agendar|confirmo)\b/;
const WAITLIST = /\blista de espera\b|\bna lista\b|\bavis(?:a|e|ar) (?:se|quando)\b/;

export const wantsWaitlist = (scene: PickScene): boolean =>
  !scene.fromButton && WAITLIST.test(plain(scene.turnText));

/** The person restated the day, gave no time and pointed at no offered time. */
export function dayOnlyReply(scene: PickScene): boolean {
  if (scene.fromButton) return false;
  const said = plain(scene.turnText);
  const gaveTime = patientTimesIn(scene.turnText).length + bareHours(scene.turnText).length > 0;
  return DAY_WORD.test(said) && !gaveTime && !TIED_TO_TIME.test(said);
}
