import { useState } from 'react';
import { ClipboardList, Copy as CopyIcon } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { api } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { useAnamnesis } from '../assistant/anamnesis-api';
import { CardList, Note, Section } from '../screens/section';
import { dayLabel } from './customer-format';

// H-81: the anamnesis answers (health data). Only the owner and the professional get them from
// the API (every read is audited); for anyone else the section does not show.

interface Form {
  id: string;
  createdAt: string;
  expiresAt: string;
  sentAt: string | null;
  answeredAt: string | null;
  answers: { question: string; answer: string }[] | null;
}

const Copy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Anamnese',
    intro:
      'O que o cliente respondeu antes da consulta, só para você. O assistente não lê. Some em 90 dias.',
    makeLink: 'Gerar link das perguntas',
    linkLabel: 'Link para enviar ao cliente',
    copy: 'Copiar',
    copied: 'Link copiado. Envie pelo WhatsApp.',
    linkNote: 'Vale por 7 dias e só pode ser respondido uma vez. Ele não fica salvo: copie agora.',
    answered: (day: string) => `Respondida em ${day}`,
    declined: 'Preferiu não responder.',
    waiting: (day: string) => `Esperando resposta · link vale até ${day}`,
    expired: 'Link vencido sem resposta.',
    erase: 'Apagar',
    failed: 'Não conseguimos concluir. Tente de novo.',
  },
  [Locale.enUS]: {},
});

const POST = 'POST';
const DELETE = 'DELETE';
const path = (customerId: string) => `/api/customers/${customerId}/anamnesis`;

function useForms(customerId: string) {
  return useQuery({
    queryKey: [path(customerId)],
    queryFn: () => api<{ forms: Form[] }>(path(customerId)),
    retry: false,
  });
}

function useFormActions(customerId: string) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: [path(customerId)] });
  return {
    link: useMutation({
      mutationFn: () => api<{ url: string }>(`${path(customerId)}/link`, { method: POST }),
      onSettled: refresh,
    }),
    erase: useMutation({
      mutationFn: (id: string) => api<unknown>(`${path(customerId)}/${id}`, { method: DELETE }),
      onSettled: refresh,
    }),
  };
}

export function AnamnesisSection({ customerId }: Readonly<{ customerId: string }>) {
  const forms = useForms(customerId);
  const settings = useAnamnesis();
  const actions = useFormActions(customerId);
  const list = forms.data?.forms ?? [];
  if (!forms.data || (list.length === 0 && !settings.data?.enabled)) return null;
  return (
    <Section icon={ClipboardList} title={Copy.heading}>
      <Note>{Copy.intro}</Note>
      {list.length > 0 && (
        <CardList>
          {list.map((form) => (
            <FormItem
              key={form.id}
              form={form}
              onErase={() => {
                actions.erase.mutate(form.id, { onError: () => notifyError(Copy.failed) });
              }}
              pending={actions.erase.isPending}
            />
          ))}
        </CardList>
      )}
      {settings.data?.enabled && <LinkMaker actions={actions} />}
    </Section>
  );
}

function FormItem({
  form,
  onErase,
  pending,
}: Readonly<{ form: Form; onErase: () => void; pending: boolean }>) {
  return (
    <li className="grid gap-3 px-4 py-3">
      <FormBody form={form} />
      {form.answeredAt && (
        <Button
          variant="outline"
          className="justify-self-start"
          pending={pending}
          onClick={onErase}
        >
          {Copy.erase}
        </Button>
      )}
    </li>
  );
}

function FormBody({ form }: Readonly<{ form: Form }>) {
  if (!form.answeredAt) {
    const open = new Date(form.expiresAt) > new Date();
    return (
      <p className="text-sm text-muted-foreground">
        {open ? Copy.waiting(dayLabel(form.expiresAt)) : Copy.expired}
      </p>
    );
  }
  const answers = form.answers ?? [];
  return (
    <>
      {answers.length === 0 ? (
        <p>{Copy.declined}</p>
      ) : (
        <dl className="grid gap-3">
          {answers.map((line) => (
            <div key={line.question} className="grid gap-0.5">
              <dt className="text-sm text-muted-foreground">{line.question}</dt>
              <dd className="text-pretty">{line.answer}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-sm text-muted-foreground">{Copy.answered(dayLabel(form.answeredAt))}</p>
    </>
  );
}

function LinkMaker({ actions }: Readonly<{ actions: ReturnType<typeof useFormActions> }>) {
  const [url, setUrl] = useState<string | null>(null);
  if (!url)
    return (
      <div className="px-4 pt-3 md:px-0">
        <Button
          variant="outline"
          pending={actions.link.isPending}
          onClick={() => {
            actions.link.mutate(undefined, {
              onSuccess: (data) => {
                setUrl(data.url);
              },
              onError: () => notifyError(Copy.failed),
            });
          }}
        >
          {Copy.makeLink}
        </Button>
      </div>
    );
  return <LinkShown url={url} />;
}

/** The secret is shown once: it is not stored, so it is copied now. */
function LinkShown({ url }: Readonly<{ url: string }>) {
  return (
    <div className="grid gap-2 px-4 pt-3 md:px-0">
      <label className="grid gap-1 text-sm font-semibold">
        {Copy.linkLabel}
        <Input
          readOnly
          value={url}
          onFocus={(event) => {
            event.target.select();
          }}
        />
      </label>
      <p className="text-sm text-muted-foreground">{Copy.linkNote}</p>
      <Button
        variant="outline"
        className="justify-self-start"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => toast.success(Copy.copied));
        }}
      >
        <CopyIcon aria-hidden="true" />
        {Copy.copy}
      </Button>
    </div>
  );
}
