import { CircleAlert, Check, MessageCircle, QrCode, type LucideIcon } from 'lucide-react';
import { RiseBlock } from '../screens/rise';
import type { ReactNode } from 'react';
import { ChoiceCopy as Copy } from './choice-copy';
import { ConnectedCard } from './connected-card';
import { Way } from './disconnect-api';
import { useQrStatus, type QrChannel } from './qr-api';
import { QrSection } from './qr-section';
import { useWhatsappStatus, type WhatsappChannel } from './whatsapp-api';
import { WhatsappConnect } from './whatsapp-section';

const CARD = 'rounded-2xl bg-card p-5 shadow-card md:p-6';

/**
 * Meu consultório › WhatsApp. Nothing connected: both ways side by side with their trade-offs,
 * the owner picks. Connected: only the way in use, with its state.
 */
export function ConnectionChoice({ withHistory = true }: Readonly<{ withHistory?: boolean }>) {
  const official = useWhatsappStatus().data;
  const qr = useQrStatus().data;
  if (qr?.channel || official?.channel)
    return <InUse qr={qr?.channel} official={official?.channel} withHistory={withHistory} />;
  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground">{Copy.intro}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <WayCard
          icon={MessageCircle}
          index={0}
          title={Copy.officialTitle}
          badge={Copy.recommended}
          pros={Copy.officialPros}
          cons={Copy.officialCons}
          cost={Copy.officialCost}
        >
          <WhatsappConnect withHistory={withHistory} />
        </WayCard>
        <WayCard
          icon={QrCode}
          index={1}
          title={Copy.qrTitle}
          pros={Copy.qrPros}
          cons={Copy.qrCons}
          cost={Copy.qrCost}
        >
          {qr?.available ? (
            <QrSection compact />
          ) : (
            <p className="text-sm text-muted-foreground">{Copy.qrOff}</p>
          )}
        </WayCard>
      </div>
    </div>
  );
}

function InUse({
  qr,
  official,
  withHistory,
}: Readonly<{
  qr: QrChannel | null | undefined;
  official: WhatsappChannel | null | undefined;
  withHistory: boolean;
}>) {
  return (
    <div className={CARD}>
      {qr ? (
        <ConnectedCard way={Way.qr} {...qr}>
          <QrSection />
        </ConnectedCard>
      ) : (
        official && (
          <ConnectedCard way={Way.official} {...official}>
            <WhatsappConnect withHistory={withHistory} />
          </ConnectedCard>
        )
      )}
    </div>
  );
}

interface WayProps {
  icon: LucideIcon;
  index: number;
  title: string;
  badge?: string;
  pros: readonly string[];
  cons: readonly string[];
  /** What it costs, in one line with an estimate (owner, 02/12/2026). */
  cost: string;
  children: ReactNode;
}

function WayCard(props: Readonly<WayProps>) {
  const { icon: Icon, index, title, badge, pros, cons, cost, children } = props;
  return (
    <RiseBlock index={index} className={`flex flex-col gap-4 ${CARD}`}>
      <h2 className="flex flex-wrap items-center gap-3 text-lg">
        <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
          <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        {title}
        {badge && (
          <span className="rounded-full bg-jade-soft px-2 py-0.5 text-xs font-medium text-jade-ink">
            {badge}
          </span>
        )}
      </h2>
      <Points label={Copy.pros} items={pros} icon={<Check className="size-4 text-ok" />} />
      <Points
        label={Copy.cons}
        items={cons}
        icon={<CircleAlert className="size-4 text-attention" />}
      />
      <p className="rounded-xl bg-muted px-4 py-3 text-sm">
        <span className="font-semibold">{Copy.costLabel}: </span>
        {cost}
      </p>
      <div className="mt-auto border-t pt-4">{children}</div>
    </RiseBlock>
  );
}

function Points({
  label,
  items,
  icon,
}: Readonly<{ label: string; items: readonly string[]; icon: ReactNode }>) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">{label}</p>
      <ul className="grid gap-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-sm">
            <span aria-hidden="true" className="mt-0.5">
              {icon}
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
