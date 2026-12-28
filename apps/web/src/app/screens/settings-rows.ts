import { readActAs } from '@/lib/act-as';
import { useActiveRole } from '@/lib/active-role';
import { MoreCopy } from '@/copy';
import { Route } from '@/routes';
import { ConfigChatCopy } from '../config-chat/config-chat-copy';
import { useOnboarding } from '../onboarding/onboarding-api';
import { OperatorCopy } from '../operator/operator-copy';
import { useIsOperator } from '../operator/operator-api';
import { TeamRole } from '../team/team-copy';
import type { MoreRow } from './more-item-link';

/**
 * The settings pages, shared by "Mais" on the phone and "Mais" in the sidebar. Equipe is
 * the owner's: the others do not see the row; the operator also gets the operator area.
 */
export function useSettingsRows(): MoreRow[] {
  const operator = useIsOperator();
  const unanswered = useOnboarding().data?.checklist.unanswered;
  const role = useActiveRole();
  const rows: MoreRow[] = (MoreCopy.items as readonly MoreRow[])
    .filter((row) => row.to !== Route.team || role === TeamRole.owner)
    .map((row) => (row.to === Route.assistant ? { ...row, badge: unanswered } : row));
  if (role === TeamRole.owner)
    rows.unshift({ label: ConfigChatCopy.title, hint: ConfigChatCopy.hint, to: Route.configChat });
  // Inside a client's panel (H-209) the operator area is reached by leaving it, not from here.
  if (operator && !readActAs())
    rows.push({ label: OperatorCopy.title, hint: '', to: Route.operator });
  return rows;
}
