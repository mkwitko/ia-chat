import { notifyError } from '@/lib/notify';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Shortcut, useShortcut } from '@/lib/shortcuts';
import { UNDO_WINDOW_MS, UndoCopy } from '@/components/ui/undo';
import { Control, useSetControl } from './inbox-api';
import { ConversationCopy as Copy } from './inbox-copy';
import { ensureOnline } from './online';
import { PersonalCopy } from './personal-contact';

const other = (to: Control) => (to === Control.human ? Control.ai : Control.human);

/** Switch who answers; the toast says what changed and offers to switch back. */
function useChangeControl(conversationId: string) {
  const set = useSetControl(conversationId);
  const change = (to: Control) => {
    if (!ensureOnline()) return;
    set.mutate(to, {
      onSuccess: () => {
        toast(to === Control.human ? Copy.nowYours : Copy.nowAssistant, {
          duration: UNDO_WINDOW_MS,
          action: {
            label: UndoCopy.undo,
            onClick: () => {
              set.mutate(other(to), {
                onSuccess: () => toast(UndoCopy.undone),
                onError: () => notifyError(Copy.controlFailed),
              });
            },
          },
        });
      },
      onError: () => notifyError(Copy.controlFailed),
    });
  };
  return { change, pending: set.isPending };
}

const HINT_ID = 'control-hint';

/**
 * DESIGN.md: "Assumir" with the assistant, "Devolver ao assistente" with you. Lives in the
 * conversation header (round 6): no row of its own on the phone; the hint shows under the name.
 */
export function ControlBar({
  conversationId,
  control,
}: Readonly<{ conversationId: string; control: Control }>) {
  const { change, pending } = useChangeControl(conversationId);
  const mine = control === Control.human;
  useShortcut(
    Shortcut.takeOver,
    () => {
      change(Control.human);
    },
    !mine && !pending,
  );
  return (
    <div role="group" aria-label={Copy.controlLabel} className="shrink-0">
      <Button
        variant="outline"
        disabled={pending}
        aria-describedby={HINT_ID}
        onClick={() => {
          change(mine ? Control.ai : Control.human);
        }}
      >
        {mine ? (
          <>
            <span className="sm:hidden">{Copy.handBackShort}</span>
            <span className="max-sm:hidden">{Copy.handBack}</span>
          </>
        ) : (
          Copy.takeOver
        )}
      </Button>
    </div>
  );
}

/** Who answers, in one sentence; read with the button, shown under the name from md. */
export function ControlHint({
  control,
  personal = false,
}: Readonly<{ control: Control; personal?: boolean }>) {
  return (
    <p id={HINT_ID} className="truncate text-sm text-muted-foreground max-md:sr-only">
      {hintOf(control, personal)}
    </p>
  );
}

function hintOf(control: Control, personal: boolean): string {
  if (control !== Control.human) return Copy.takeOverHint;
  return personal ? PersonalCopy.marked : Copy.handBackHint;
}
