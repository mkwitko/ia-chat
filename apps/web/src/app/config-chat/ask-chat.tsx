import { Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { useActiveRole } from '@/lib/active-role';
import { Route } from '@/routes';
import { TeamRole } from '../team/team-copy';
import { SCREEN_PROMPT } from './chat-topics';
import { ConfigChatCopy as Copy } from './config-chat-copy';

export interface DraftState {
  draft: string;
}

/** H-285: "Mudar pelo chat" on the screens whose subject the chat changes. Owner only. */
export function AskChat({ className }: Readonly<{ className?: string | undefined }>) {
  const owner = useActiveRole() === TeamRole.owner;
  const draft = SCREEN_PROMPT[useLocation().pathname];
  if (!owner || !draft) return null;
  return (
    <Button asChild variant="ghost" className={className}>
      <Link to={Route.configChat} state={{ draft } satisfies DraftState}>
        <Sparkles aria-hidden="true" />
        {Copy.askHere}
      </Link>
    </Button>
  );
}
