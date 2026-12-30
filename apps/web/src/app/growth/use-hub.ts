import { useReminders } from '../account-settings/reminders-api';
import { useAnamnesis } from '../assistant/anamnesis-api';
import { useFeatures } from '../features/features-api';
import type { HubData } from './automation-model';
import { useAutoMessages } from './auto-messages-api';
import { useLeadFollowUp, useReturnAlert, useReviewRequest } from './growth-api';
import { useMessageSwitches } from './message-switches-api';
import { useMessageTemplates } from './template-api';

export interface HubState {
  data: HubData | undefined;
  isError: boolean;
  retry: () => void;
}

/** Everything the automatic messages are made of; `data` only when all of it arrived. */
export function useHub(): HubState {
  const queries = {
    features: useFeatures(),
    followUp: useLeadFollowUp(),
    review: useReviewRequest(),
    reminders: useReminders(),
    returnAlert: useReturnAlert(),
    autoMessages: useAutoMessages(),
    switches: useMessageSwitches(),
    anamnesis: useAnamnesis(),
    templates: useMessageTemplates(),
  };
  const all = Object.values(queries);
  return {
    data: loaded(queries),
    isError: all.some((query) => query.isError),
    retry: () => {
      for (const query of all) if (query.isError) void query.refetch();
    },
  };
}

type Loading = {
  [Key in Exclude<keyof HubData, 'features'>]: { data: HubData[Key] | undefined };
} & {
  features: { data: Pick<HubData, 'features'> | undefined };
};

function loaded(queries: Loading): HubData | undefined {
  const { features, followUp, review, reminders, returnAlert } = queries;
  const { autoMessages, switches, anamnesis, templates } = queries;
  if (!features.data || !followUp.data || !review.data) return undefined;
  if (!reminders.data || !returnAlert.data || !autoMessages.data) return undefined;
  if (!switches.data || !anamnesis.data || !templates.data) return undefined;
  return {
    features: features.data.features,
    followUp: followUp.data,
    review: review.data,
    reminders: reminders.data,
    returnAlert: returnAlert.data,
    autoMessages: autoMessages.data,
    switches: switches.data,
    anamnesis: anamnesis.data,
    templates: templates.data,
  };
}
