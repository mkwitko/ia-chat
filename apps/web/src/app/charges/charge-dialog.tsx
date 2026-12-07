import { HandCoins } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatCents } from '@/lib/money';
import { notifyError } from '@/lib/notify';
import { Route } from '@/routes';
import {
  ChargeAction,
  ChargeKind,
  useChargeAction,
  useChargeOptions,
  useChargesOn,
  useMakeCharge,
  type ChargeOptions,
  type ChargeRequest,
  type MadeCharge,
} from './charges-api';
import { ChargesCopy as Copy } from './charges-copy';

// H-107: "Cobrar por Pix" on the client file and on an appointment. One tap on what to charge,
// then send it in the conversation or copy the code. Nothing is paid by sending.

const CONFLICT = 409;
const NO_CONVERSATION = 'no_conversation';

interface Props {
  contactId: string;
  /** From an appointment: its service is offered first and the charge points at the visit. */
  appointment?: { id: string; serviceId: string } | undefined;
  className?: string;
}

export function ChargeButton({ contactId, appointment, className }: Readonly<Props>) {
  const on = useChargesOn();
  const [open, setOpen] = useState(false);
  if (!on) return null;
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="outline" className={className}>
          <HandCoins aria-hidden="true" />
          {Copy.open}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] fade-in" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 grid sheet-in gap-4 rounded-t-2xl border bg-popover p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-popover-foreground shadow-card sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[28rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <Dialog.Title className="text-lg">{Copy.title}</Dialog.Title>
          <Dialog.Description className="text-muted-foreground">{Copy.intro}</Dialog.Description>
          {open && <Chooser contactId={contactId} appointment={appointment} />}
          <Dialog.Close asChild>
            <Button variant="ghost">{Copy.close}</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Chooser({ contactId, appointment }: Readonly<Omit<Props, 'className'>>) {
  const options = useChargeOptions(true);
  const make = useMakeCharge(contactId);
  const [made, setMade] = useState<MadeCharge | null>(null);
  if (made) return <Made made={made} />;
  if (!options.data) return null;
  if (!options.data.keySaved)
    return (
      <Link to={Route.depositSettings} className="font-semibold underline">
        {Copy.noKey} {Copy.keyLink}
      </Link>
    );
  const { services, packages } = options.data;
  if (services.length === 0 && packages.length === 0) return <p>{Copy.nothing}</p>;
  const pick = (request: ChargeRequest) => {
    make.mutate(request, { onSuccess: setMade, onError: () => notifyError(Copy.failed) });
  };
  return <Choices {...{ services, packages, appointment, pick }} disabled={make.isPending} />;
}

interface ChoicesProps {
  services: ChargeOptions['services'];
  packages: ChargeOptions['packages'];
  appointment: Props['appointment'];
  disabled: boolean;
  pick: (request: ChargeRequest) => void;
}

function Choices({ services, packages, appointment, disabled, pick }: Readonly<ChoicesProps>) {
  const first = appointment?.serviceId;
  return (
    <div className="grid gap-2">
      {[...services]
        .sort((a, b) => Number(b.id === first) - Number(a.id === first))
        .map((service) => (
          <ChoiceButton
            key={service.id}
            label={`${Copy.session} · ${service.name}`}
            priceCents={service.priceCents}
            disabled={disabled}
            onPick={() => {
              pick({
                kind: ChargeKind.session,
                serviceId: service.id,
                ...(appointment?.serviceId === service.id ? { appointmentId: appointment.id } : {}),
              });
            }}
          />
        ))}
      {packages.map((item) => (
        <ChoiceButton
          key={item.name}
          label={`${item.name} (${Copy.sessionsOf(item.sessions ?? 0)})`}
          priceCents={item.priceCents}
          disabled={disabled}
          onPick={() => {
            pick({ kind: ChargeKind.package, name: item.name });
          }}
        />
      ))}
    </div>
  );
}

interface ChoiceProps {
  label: string;
  priceCents: number;
  disabled: boolean;
  onPick: () => void;
}

function ChoiceButton({ label, priceCents, disabled, onPick }: Readonly<ChoiceProps>) {
  return (
    <Button variant="outline" className="justify-between" disabled={disabled} onClick={onPick}>
      <span>{label}</span>
      <span className="tabular-nums">{formatCents(priceCents)}</span>
    </Button>
  );
}

function Made({ made }: Readonly<{ made: MadeCharge }>) {
  const act = useChargeAction();
  const send = () => {
    act.mutate(
      { id: made.id, action: ChargeAction.send },
      {
        onSuccess: () => toast.success(Copy.sent),
        onError: (error) => {
          const none = error instanceof ApiError && error.status === CONFLICT;
          notifyError(
            none && error.code === NO_CONVERSATION ? Copy.noConversation : Copy.sendFailed,
          );
        },
      },
    );
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(made.code);
      toast.success(Copy.copied);
    } catch {
      toast(Copy.copyFailed, { description: made.code, duration: Infinity });
    }
  };
  return (
    <div className="grid gap-2">
      <p className="font-semibold">{Copy.made}</p>
      <Button pending={act.isPending} onClick={send}>
        {Copy.sendInChat}
      </Button>
      <Button variant="outline" onClick={() => void copy()}>
        {Copy.copyCode}
      </Button>
    </div>
  );
}
