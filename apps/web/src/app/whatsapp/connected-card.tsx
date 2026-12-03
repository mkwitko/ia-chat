import { MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatPhone } from '../customers/customer-format';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { ApiError } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { notifyError } from '@/lib/notify';
import { TeamRole } from '../team/team-copy';
import { ConnectedCopy as Copy } from './connected-copy';
import { useDisconnect, Way } from './disconnect-api';
import { ChannelStatus } from './whatsapp-api';

const FORBIDDEN = 403;
const STATUS_TEXT: Readonly<Record<ChannelStatus, string>> = {
  [ChannelStatus.connected]: Copy.connected,
  [ChannelStatus.pending]: Copy.pending,
  [ChannelStatus.disconnected]: Copy.down,
  [ChannelStatus.restricted]: Copy.restricted,
  [ChannelStatus.removed]: Copy.pending,
};

interface Props {
  way: Way;
  status: ChannelStatus;
  displayPhone: string | null;
  /** Details of the way in use (QR code to scan, setup retry, history import). */
  children?: ReactNode;
}

/** One card for the way in use: which one, the number, the state and (owner) "Desconectar". */
export function ConnectedCard({ way, status, displayPhone, children }: Readonly<Props>) {
  const owner = authClient.useActiveMember().data?.role === TeamRole.owner;
  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
          <MessageCircle className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="grid min-w-0 flex-1 gap-1">
          <h2 className="text-lg">{way === Way.official ? Copy.official : Copy.qr}</h2>
          <p className="text-sm text-muted-foreground">
            {Copy.numberLabel}:{' '}
            <span className="font-semibold text-foreground">
              {displayPhone ? formatPhone(displayPhone) : Copy.noPhone}
            </span>
          </p>
          <p role="status" className="text-sm font-medium">
            {STATUS_TEXT[status]}
          </p>
        </div>
        {owner && <DisconnectButton way={way} />}
      </div>
      {children}
    </section>
  );
}

function DisconnectButton({ way }: Readonly<{ way: Way }>) {
  const disconnect = useDisconnect(way);
  const ask = async () => {
    const ok = await confirmAction({
      title: Copy.confirmTitle,
      body: Copy.confirmBody,
      confirm: Copy.disconnect,
      destructive: true,
    });
    if (!ok) return;
    disconnect.mutate(undefined, {
      onError: (error) =>
        notifyError(
          error instanceof ApiError && error.status === FORBIDDEN ? Copy.ownerOnly : Copy.failed,
        ),
    });
  };
  return (
    <Button variant="outline" pending={disconnect.isPending} onClick={() => void ask()}>
      {Copy.disconnect}
    </Button>
  );
}
