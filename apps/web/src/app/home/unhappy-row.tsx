import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { conversationPath, customerPath } from '@/routes';
import { useUnhappySeen, type UnhappyVisit } from './home-api';
import { HomeCopy as Copy } from './home-copy';

// H-134: "Poderia melhorar" reaches only the account. One line, a way to the conversation and a
// "Visto" that closes it for everyone.

export function UnhappyRow({ item }: Readonly<{ item: UnhappyVisit }>) {
  const seen = useUnhappySeen();
  const to = item.conversationId
    ? conversationPath(item.conversationId)
    : customerPath(item.contactId);
  return (
    <li className="flex items-center gap-2 pr-3">
      <Link
        to={to}
        className="flex min-h-14 flex-1 items-center gap-3 px-4 py-2 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="grid flex-1 gap-0.5">
          <span className="font-medium">{Copy.unhappy(item.patientName ?? Copy.noPatient)}</span>
          <span className="text-sm text-muted-foreground">{Copy.unhappyHint}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
      <Button
        variant="ghost"
        pending={seen.isPending}
        onClick={() => {
          seen.mutate(item.id);
        }}
      >
        {Copy.unhappySeen}
      </Button>
    </li>
  );
}
