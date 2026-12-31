import { AgentCopy, DoorPlace, VisitNotice } from '@app/agent';
import { HandoffReason, type Db } from '@app/db';
import type { RespondInput, TurnReply } from '../conversation/turn-types.ts';
import type { AgentInput } from './context.ts';
import { passedOn } from './fixed-reply.ts';
import { plain, recentSaid } from './turn-text.ts';

// H-301 (pilot, 30/12/2026): "Cheguei" got "te respondo por aqui" and the person waited at the
// gate. Read by code, so the professional is always told, whatever the model does.

const ARRIVED =
  /\b(?:cheguei|chegamos|(?:to|tou|estou|estamos) (?:aqui|ai|na frente|em frente|na porta|no portao))\b/;
/** Home, work or another day: not at the clinic's door. */
const ELSEWHERE = /\b(?:nao|em casa|viagem|trabalho|ontem|quando|cheguei a)\b/;
const WORDS = /[^\p{L}\p{N}]+/u;
// ponytail: only a short message is an arrival for sure; a longer one is the model's to read.
const MAX_WORDS = 8;

export function saysArrived(text: string): boolean {
  const said = plain(text);
  const words = said.split(WORDS).filter(Boolean);
  return words.length <= MAX_WORDS && ARRIVED.test(said) && !ELSEWHERE.test(said);
}

// H-302 (same day): already inside, she was told to ring the bell twice more. Past the first
// instruction only a person can help, so the professional is called at once.
const RANG =
  /\b(?:toquei|tocamos|apertei|bati|chamei)\b.{0,20}\b(?:campainha|interfone|porta|portao)\b/;
const NOT_RUNG = /\b(?:nao|onde|ontem|quando)\b.{0,20}\b(?:toquei|tocamos|apertei|bati|chamei)\b/;
/** Only means "at the door" from someone who has just arrived. */
const INSIDE_OR_STUCK: readonly RegExp[] = [
  /\b(?:entrei|entramos|dentro|toquei|tocamos|bati|chamei)\b/,
  /\bninguem (?:abr|atend|ve[im]|respond|aparec)/,
  /\bnao (?:abr|ach|encontr)/,
  /\bnao consig\w* (?:entrar|achar|abrir)\b/,
];
const JUST_ARRIVED_MS = 3_600_000;
const MAX_DOOR_WORDS = 20;

export function saysAtTheDoor(text: string, justArrived: boolean): boolean {
  const said = plain(text);
  if (said.split(WORDS).filter(Boolean).length > MAX_DOOR_WORDS || NOT_RUNG.test(said))
    return false;
  return RANG.test(said) || (justArrived && INSIDE_OR_STUCK.some((one) => one.test(said)));
}

const INSIDE = /\b(?:entrei|entramos|dentro)\b/;
const NOT_INSIDE = /\bnao (?:entrei|entramos)\b/;
const KNOCKED = /\b(?:toquei|tocamos|apertei|bati|chamei)\b/;
const LOST = /\bnao (?:ach|encontr|consig)/;

/** Decides what the person is told to do; the way in is repeated only to who is lost. */
export function doorPlace(text: string): DoorPlace {
  const said = plain(text);
  if (INSIDE.test(said) && !NOT_INSIDE.test(said)) return DoorPlace.inside;
  return LOST.test(said) && !KNOCKED.test(said) ? DoorPlace.lost : DoorPlace.entrance;
}

/** Inside, rang or cannot get in: a fixed answer, the urgent notice and the professional. */
export async function atTheDoor(
  { db, now }: { db: Db; now: Date },
  turn: RespondInput,
  { input, notified }: { input: AgentInput; notified: boolean },
): Promise<TurnReply | undefined> {
  const texts = turn.messages.map(({ text }) => text ?? '');
  const said = texts.join('\n');
  if (!saysAtTheDoor(said, true)) return undefined;
  const recent = (await recentSaid({ ...turn, db })).filter(
    ({ patient, createdAt }) => patient && now.getTime() - createdAt.getTime() < JUST_ARRIVED_MS,
  );
  const justArrived = [...recent.map(({ text }) => text), ...texts].some(saysArrived);
  if (!saysAtTheDoor(said, justArrived)) return undefined;
  const { identity, professionalName: name, arrival, business } = input.profile;
  const text = AgentCopy.atTheDoor({
    identity,
    place: doorPlace(said),
    name,
    // With several places, the way into the first one may be the wrong one.
    arrival: business?.otherPlaces.length ? undefined : arrival,
    notified,
  });
  return { ...passedOn(text, HandoffReason.at_the_door), visitNotice: VisitNotice.waiting };
}

/** The answer goes out as it is; the professional is told somebody is at the door. */
export const withArrival = (reply: TurnReply, { messages }: RespondInput): TurnReply =>
  !reply.visitNotice && saysArrived(messages.map((message) => message.text ?? '').join('\n'))
    ? { ...reply, visitNotice: VisitNotice.arrived }
    : reply;
