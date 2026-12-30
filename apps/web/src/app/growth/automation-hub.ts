import type { FeatureKey } from '../features/features-api';
import {
  bookingCards,
  comeBackCards,
  ControlKind,
  reminderCards,
  visitCards,
  type AutomationCard,
  type HubData,
} from './automation-model';

export const GroupKey = {
  booking: 'booking',
  before: 'before',
  after: 'after',
  comeBack: 'comeBack',
} as const;
export type GroupKey = (typeof GroupKey)[keyof typeof GroupKey];

export interface AutomationGroup {
  key: GroupKey;
  cards: AutomationCard[];
}
export interface AutomationHub {
  groups: AutomationGroup[];
  /** Messages of a higher plan, out of the way of the ones the business has. */
  locked: AutomationCard[];
  remindersOn: boolean;
}

const isLocked = ({ control }: AutomationCard) => control.kind === ControlKind.locked;

/** H-293: every automatic message, grouped by the moment of the client's journey. */
export function automationHub(data: HubData): AutomationHub {
  const feature = (key: FeatureKey) => data.features.find((state) => state.feature === key);
  const all: AutomationGroup[] = [
    { key: GroupKey.booking, cards: bookingCards(data) },
    { key: GroupKey.before, cards: reminderCards(data, feature) },
    { key: GroupKey.after, cards: visitCards(data, feature) },
    { key: GroupKey.comeBack, cards: comeBackCards(data, feature) },
  ];
  const groups = all
    .map(({ key, cards }) => ({ key, cards: cards.filter((card) => !isLocked(card)) }))
    // The reminders stay even with no time chosen: that is where one is chosen.
    .filter(({ key, cards }) => key === GroupKey.before || cards.length > 0);
  return {
    groups,
    locked: all.flatMap(({ cards }) => cards).filter(isLocked),
    remindersOn: data.switches.reminders,
  };
}

export const cardOf = (hub: AutomationHub, key: string): AutomationCard | undefined =>
  [...hub.groups.flatMap(({ cards }) => cards), ...hub.locked].find((card) => card.key === key);
