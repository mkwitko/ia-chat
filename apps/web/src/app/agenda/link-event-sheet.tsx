import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { Path, type GoogleBusyItem } from './agenda-api';
import { LinkCopy as Copy } from './link-copy';
import { PatientPicker } from './patient-picker';
import { ServiceSelect } from './service-select';
import { errorText } from './use-booking-form';

// H-224 (owner, 22/12/2026): one task, one sheet: the Google event becomes an appointment of the
// patient its title names (preselected) or of one the professional picks, for a service.

const LINK_PATH = '/api/agenda/link-event';

interface LinkInput {
  item: GoogleBusyItem;
  contactId: string;
  serviceId: string;
}

/** The agenda (and its busy blocks, under the same key) reloads: the block becomes the visit. */
function useLinkEvent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ item, contactId, serviceId }: LinkInput) =>
      api(LINK_PATH, {
        method: 'POST',
        body: {
          professionalId: item.professionalId,
          eventId: item.eventId,
          startsAt: item.startsAt,
          endsAt: item.endsAt,
          contactId,
          serviceId,
        },
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: [Path.agenda] }),
  });
}

interface SheetProps {
  item: GoogleBusyItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LinkEventSheet({ item, open, onOpenChange }: Readonly<SheetProps>) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content className="sheet-in fixed inset-x-0 bottom-0 z-50 grid max-h-[90dvh] gap-4 overflow-y-auto rounded-t-2xl border bg-popover p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-popover-foreground shadow-card sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[32rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <Dialog.Title className="text-lg text-balance">{Copy.title}</Dialog.Title>
          <Dialog.Description className="text-pretty text-muted-foreground">
            {item.title ? `${item.title}. ` : ''}
            {Copy.body}
          </Dialog.Description>
          <LinkForm
            item={item}
            onDone={() => {
              onOpenChange(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function LinkForm({ item, onDone }: Readonly<{ item: GoogleBusyItem; onDone: () => void }>) {
  const [contactId, setContactId] = useState(item.suggestion?.contactId ?? '');
  const [serviceId, setServiceId] = useState('');
  const link = useLinkEvent();
  const submit = () => {
    link.mutate(
      { item, contactId, serviceId },
      {
        onSuccess: () => {
          toast.success(Copy.done);
          onDone();
        },
        onError: (error: Error) => {
          notifyError(errorText(error));
        },
      },
    );
  };
  return (
    <div className="grid gap-5">
      <PatientField suggested={item.suggestion ?? null} onChange={setContactId} />
      <ServiceSelect value={serviceId} onChange={setServiceId} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Dialog.Close asChild>
          <Button variant="outline">{Copy.back}</Button>
        </Dialog.Close>
        <Button disabled={!contactId || !serviceId} pending={link.isPending} onClick={submit}>
          {Copy.confirm}
        </Button>
      </div>
    </div>
  );
}

interface PatientFieldProps {
  suggested: GoogleBusyItem['suggestion'];
  onChange: (contactId: string) => void;
}

/** The suggested patient with a way out, or the search (existing patients only). */
function PatientField({ suggested, onChange }: Readonly<PatientFieldProps>) {
  const [picking, setPicking] = useState(!suggested);
  if (picking || !suggested)
    return (
      <PatientPicker
        existingOnly
        onChange={(choice) => {
          onChange(choice && 'contactId' in choice ? choice.contactId : '');
        }}
      />
    );
  return (
    <SuggestedPatient
      name={suggested.name}
      onOther={() => {
        onChange('');
        setPicking(true);
      }}
    />
  );
}

function SuggestedPatient({ name, onOther }: Readonly<{ name: string; onOther: () => void }>) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-semibold">{Copy.suggested}</p>
      <p className="rounded-xl border border-primary bg-primary px-4 py-3 text-base font-semibold text-primary-foreground">
        {name}
      </p>
      <Button type="button" variant="ghost" className="justify-self-start" onClick={onOther}>
        {Copy.other}
      </Button>
    </div>
  );
}
