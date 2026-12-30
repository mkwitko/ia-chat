import { shortTime } from './conversation-row';
import { Control, type ControlEvent } from './inbox-api';
import { ConversationCopy as Copy } from './inbox-copy';
import { PersonalCopy, PersonalSuggestion } from './personal-contact';

// Who answers changed, or the assistant noticed something: a line between the messages.

const Reason = {
  ownerEcho: 'owner_echo',
  agentHandoff: 'agent_handoff',
  safety: 'safety',
  system: 'system',
  personal: 'personal',
  looksPersonal: 'looks_personal',
  clientUpset: 'client_upset',
} as const;

function eventText({ to, reason }: ControlEvent): string {
  if (reason === Reason.clientUpset) return Copy.clientUpset;
  if (to === Control.ai) return Copy.gaveBack;
  if (reason === Reason.ownerEcho) return Copy.ownerEcho;
  if (reason === Reason.agentHandoff) return Copy.handoff;
  if (reason === Reason.safety) return Copy.safety;
  if (reason === Reason.system) return Copy.botLoop;
  if (reason === Reason.personal) return PersonalCopy.event;
  return Copy.tookOver;
}

interface EventLineProps {
  event: ControlEvent;
  conversationId: string;
  personal: boolean;
}

export function EventLine({ event, conversationId, personal }: Readonly<EventLineProps>) {
  if (event.reason === Reason.looksPersonal)
    return personal ? null : <PersonalSuggestion conversationId={conversationId} />;
  return (
    <p className="justify-self-center rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
      {eventText(event)} às {shortTime(event.at)}
    </p>
  );
}
