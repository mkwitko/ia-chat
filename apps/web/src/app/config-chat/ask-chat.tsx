import { Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { useActiveRole } from '@/lib/active-role';
import { Route } from '@/routes';
import { TeamRole } from '../team/team-copy';
import { SCREEN_PROMPT, SCREEN_TOPIC } from './chat-topics';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** The sentence begun in the field, or the subject the menu opens at (H-291). */
export interface AskState {
  draft?: string | undefined;
  topic?: string | undefined;
}

/** H-285: "Mudar pelo chat" on the screens whose subject the chat changes. Owner only. */
export function AskChat({ className }: Readonly<{ className?: string | undefined }>) {
  const owner = useActiveRole() === TeamRole.owner;
  const { pathname } = useLocation();
  const draft = SCREEN_PROMPT[pathname];
  const topic = SCREEN_TOPIC[pathname];
  if (!owner || !(draft ?? topic)) return null;
  return (
    <Button asChild variant="ghost" className={className}>
      <Link to={Route.configChat} state={{ draft, topic } satisfies AskState}>
        <Sparkles aria-hidden="true" />
        {Copy.askHere}
      </Link>
    </Button>
  );
}
