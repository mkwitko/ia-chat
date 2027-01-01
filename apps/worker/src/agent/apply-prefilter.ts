import type { AiGateway } from '@app/ai';
import { AgentCopy, prefilter, PrefilterKind } from '@app/agent';
import { ConsentKind, type Db } from '@app/db';
import { everWrote, sentToday } from '../conversation/recent-fixed.ts';
import type { RespondInput, TurnReply } from '../conversation/turn.ts';
import { recordConsentWords } from './client-consent.ts';
import type { AgentInput } from './context.ts';
import { fileReply } from './file-reply.ts';
import { fixed } from './fixed-reply.ts';

// Spec 04, "Fluxo de um turno", step 1: what is decided before any reply of the model.

interface PrefilterInput {
  input: AgentInput;
  urgent: TurnReply;
  now: Date;
  /** H-310: the list fired on a hypothetical question, and the judge will be asked about it. */
  asked: boolean;
}

/** undefined: go on to the model. null or a reply: the pre-filter decided. */
export async function applyPrefilter(
  deps: { db: Db; gateway: AiGateway },
  turn: RespondInput,
  { input, urgent, now, asked }: PrefilterInput,
): Promise<TurnReply | null | undefined> {
  const { db } = deps;
  // Consent first: "PARAR" counts even when urgency picks the reply.
  const recorded = await recordConsentWords(db, {
    tenantId: turn.tenantId,
    contactId: input.contactId,
    messages: turn.messages,
  });
  const { kind } = prefilter(turn.messages, input.urgencyTerms);
  if (kind === PrefilterKind.urgency) return asked ? undefined : urgent;
  if (kind === PrefilterKind.ignore) return null;
  // H-262: a robot's card or poll. Who never wrote a word here is not asked to write in text.
  if (kind === PrefilterKind.unsupported)
    return (await everWrote(db, turn)) ? oncePerDay(db, turn, AgentCopy.unsupported) : null;
  if (kind === PrefilterKind.mediaUnavailable)
    return oncePerDay(db, turn, AgentCopy.mediaUnavailable);
  if (kind === PrefilterKind.media) return fileReply({ ...deps, now }, turn, input);
  return consentReply(recorded);
}

function consentReply(
  recorded: Awaited<ReturnType<typeof recordConsentWords>>,
): TurnReply | undefined {
  if (recorded === ConsentKind.opt_out) return fixed(AgentCopy.optOutConfirmation, false);
  // Only the client brings consent back, and only after an opt-out; otherwise it is just a word.
  if (recorded === ConsentKind.opt_in) return fixed(AgentCopy.optInConfirmation, false);
  return undefined;
}

/** H-219: the second time inside 24 h nothing is sent (null: nothing to answer). */
async function oncePerDay(db: Db, turn: RespondInput, text: string): Promise<TurnReply | null> {
  const { tenantId, conversationId } = turn;
  return (await sentToday(db, { tenantId, conversationId, text })) ? null : fixed(text, false);
}
