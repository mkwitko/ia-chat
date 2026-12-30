import { Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { usePushState, usePushSubscribe, type PushState } from '@/lib/push';
import { PushCopy } from '../inbox/inbox-copy';
import { NoticeCard } from './notice-card';
import { NotificationsCopy as Copy } from './notifications-copy';

function stateLine(state: PushState): string {
  if (!state.available) return Copy.push.unavailable;
  if (state.subscribed) return Copy.push.on;
  return state.blocked ? Copy.push.blocked : Copy.push.off;
}

/** Web Push on this device (spec 10, "Notificações"): the urgent notices for the professional. */
export function PushCard({ index }: Readonly<{ index: number }>) {
  const state = usePushState();
  const subscribe = usePushSubscribe();
  const [pending, setPending] = useState(false);
  const canEnable = state.data?.available === true && !state.data.subscribed;
  const enable = () => {
    setPending(true);
    subscribe()
      .then(
        (granted) => {
          if (!granted) notifyError(PushCopy.denied);
        },
        () => {
          notifyError(PushCopy.failed, PushCopy.failedHint);
        },
      )
      .finally(() => {
        setPending(false);
      });
  };
  return (
    <NoticeCard icon={Smartphone} title={Copy.push.heading} body={Copy.push.body} index={index}>
      {state.data && <p className="text-sm font-medium">{stateLine(state.data)}</p>}
      {canEnable && (
        <Button className="justify-self-start" pending={pending} onClick={enable}>
          {Copy.push.enable}
        </Button>
      )}
    </NoticeCard>
  );
}
