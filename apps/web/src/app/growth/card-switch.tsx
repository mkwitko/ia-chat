import { useAnamnesis, useSaveAnamnesis } from '../assistant/anamnesis-api';
import { useSaveFeature } from '../features/features-api';
import { notifySaveError } from '../setup/feedback';
import { AutomationCopy as Copy } from './automation-copy';
import { OwnSwitch, type SwitchKey } from './automation-model';
import { useSaveMessageSwitch } from './message-switches-api';
import { TRACK } from './switch-row';

/** Where each switch is saved: its own setting, or the plan feature behind the message (H-290). */
function useToggle(target: SwitchKey) {
  const feature = useSaveFeature();
  const message = useSaveMessageSwitch();
  const anamnesis = useSaveAnamnesis();
  const { data } = useAnamnesis();
  const failed = { onError: notifySaveError };
  const pending = feature.isPending || message.isPending || anamnesis.isPending;
  const toggle = (enabled: boolean) => {
    if (target === OwnSwitch.confirmation || target === OwnSwitch.reminders)
      message.mutate({ [target]: enabled }, failed);
    else if (target !== OwnSwitch.anamnesis) feature.mutate({ feature: target, enabled }, failed);
    else if (data?.questions)
      anamnesis.mutate({ ...data, questions: data.questions, enabled }, failed);
  };
  return { pending, toggle };
}

/** On or off in place: no trip to another screen to switch a message. */
export function CardSwitch({
  target,
  on,
  title,
  words = Copy,
}: Readonly<{
  target: SwitchKey;
  on: boolean;
  title: string;
  words?: { on: string; off: string };
}>) {
  const { pending, toggle } = useToggle(target);
  return (
    <label className="relative flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        aria-label={title}
        checked={on}
        disabled={pending}
        onChange={(event) => {
          toggle(event.target.checked);
        }}
      />
      <span aria-hidden="true" className={TRACK} />
      {on ? words.on : words.off}
    </label>
  );
}
