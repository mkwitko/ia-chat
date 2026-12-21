import { Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { AccountStatus, usePayments } from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';
import { chargePath } from './receivables-model';

interface ChargeButtonProps {
  contactId: string;
  appointmentId?: string;
  serviceId?: string;
  className?: string;
}

/** "Cobrar" on an appointment and on the client's page; only once the account can receive. */
export function ChargeButton({
  contactId,
  appointmentId,
  serviceId,
  className,
}: Readonly<ChargeButtonProps>) {
  const payments = usePayments().data;
  if (payments?.status !== AccountStatus.approved) return null;
  const to = chargePath(Route.clinicCharge, {
    contact: contactId,
    ...(appointmentId ? { appointment: appointmentId } : {}),
    ...(serviceId ? { service: serviceId } : {}),
  });
  return (
    <Button asChild variant="outline" className={className}>
      <Link to={to}>
        <Wallet className="size-4" aria-hidden="true" />
        {Copy.charge}
      </Link>
    </Button>
  );
}
