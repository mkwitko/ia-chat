import { BellRing } from 'lucide-react';
import { useMessageSwitches, useSaveMessageSwitch } from '../growth/message-switches-api';
import { SwitchRow } from '../growth/switch-row';
import { notifySaveError } from '../setup/feedback';
import { NoticeCard } from './notice-card';
import { NotificationsCopy as Copy } from './notifications-copy';

/** H-303: which notices reach the professional; each switch saves at once. */
export function NoticeChoices({ index }: Readonly<{ index: number }>) {
  const { data, isError } = useMessageSwitches();
  const save = useSaveMessageSwitch();
  const on = (save.isPending ? save.variables.notices : data?.notices) ?? [];
  const toggle = (key: string, enabled: boolean) => {
    const notices = enabled ? [...on, key] : on.filter((one) => one !== key);
    save.mutate({ notices }, { onError: notifySaveError });
  };
  return (
    <NoticeCard
      icon={BellRing}
      title={Copy.choices.heading}
      body={Copy.choices.body}
      index={index}
      className="md:col-span-2"
    >
      {isError && <p className="text-sm">{Copy.loadFailed}</p>}
      {data && (
        <div className="grid gap-5">
          {Copy.choices.items.map(({ key, label, hint }) => (
            <SwitchRow
              key={key}
              id={`notice-${key}`}
              label={label}
              hint={hint}
              checked={on.includes(key)}
              disabled={save.isPending}
              onChange={(enabled) => {
                toggle(key, enabled);
              }}
            />
          ))}
        </div>
      )}
    </NoticeCard>
  );
}
