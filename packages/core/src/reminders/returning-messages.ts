import { AutoMessageKind, AutoPlaceholder, type AutoMessages } from './auto-messages.ts';

// H-281: who is already a client can get another text (no doorbell, no "how to arrive"). Without
// one, the common text goes out, so nothing changes until the professional writes it.

const RETURNING_OF: Partial<Record<AutoMessageKind, AutoMessageKind>> = {
  confirmation: AutoMessageKind.confirmationReturning,
  reminder: AutoMessageKind.reminderReturning,
  riskReminder: AutoMessageKind.riskReminderReturning,
  reminderNear: AutoMessageKind.reminderNearReturning,
};
const KINDS = Object.values(AutoMessageKind);
const PLACE = `{${AutoPlaceholder.place}}`;

export const returningKindOf = (kind: AutoMessageKind): AutoMessageKind | null =>
  RETURNING_OF[kind] ?? null;

/** The common message behind a text for who is already a client; any other kind is itself. */
export const commonKindOf = (kind: AutoMessageKind): AutoMessageKind =>
  KINDS.find((one) => RETURNING_OF[one] === kind) ?? kind;

interface OwnTextInput {
  kind: AutoMessageKind;
  stored: AutoMessages;
  returning: boolean;
}

const returningText = ({ kind, stored, returning }: OwnTextInput): string | undefined => {
  const other = returningKindOf(kind);
  return returning && other ? stored[other] : undefined;
};

/** The professional's text for this person; undefined = the default goes out. */
export const ownTextFor = (input: OwnTextInput): string | undefined =>
  returningText(input) ?? input.stored[input.kind];

/**
 * The approved template cannot change per person, but its address can: a text for existing clients
 * without {local} means they do not need "how to arrive" after the 24 h either.
 */
export const skipsArrival = (input: OwnTextInput): boolean =>
  returningText(input)?.includes(PLACE) === false;
