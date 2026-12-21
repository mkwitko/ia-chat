import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { ChoiceList, type Choice } from './choice-list';

// H-211 (owner, 21/12/2026): when you answer a client yourself (phone or panel) or the assistant
// passes you the conversation, it stays with you; after this time without a message from you,
// the assistant answers that client again.

const NEVER = 'never';
const Minutes = { half: 30, hour: 60, three: 180, day: 1440 } as const;

const ResumeCopy = defineMessages({
  [Locale.ptBR]: {
    legend: 'Quando você responde um cliente, o assistente volta a responder depois de',
    choices: [
      {
        value: String(Minutes.half),
        label: '30 minutos sem você',
        body: 'Volta rápido. Pode entrar enquanto você ainda conversa.',
      },
      {
        value: String(Minutes.hour),
        label: '1 hora sem você',
        body: 'Bom para quem responde em sequência e depois sai.',
      },
      {
        value: String(Minutes.three),
        label: '3 horas sem você',
        body: 'Recomendado. Você termina o atendimento e ele cuida do resto.',
      },
      {
        value: String(Minutes.day),
        label: '1 dia sem você',
        body: 'Ele só volta no dia seguinte à sua última mensagem.',
      },
      {
        value: NEVER,
        label: 'Só quando eu devolver',
        body: 'A conversa fica com você até tocar em "Devolver ao assistente".',
      },
    ],
  },
  [Locale.enUS]: {},
});

const toValue = (minutes: number | null) => (minutes === null ? NEVER : String(minutes));
const toMinutes = (value: string) => (value === NEVER ? null : Number(value));

export function ResumeFields({
  value,
  onChange,
}: Readonly<{ value: number | null; onChange: (minutes: number | null) => void }>) {
  const choices: readonly Choice<string>[] = ResumeCopy.choices;
  const current = toValue(value);
  return (
    <ChoiceList
      name="resumeAfterMinutes"
      legend={ResumeCopy.legend}
      choices={choices}
      value={current}
      onChange={(next) => {
        onChange(toMinutes(next));
      }}
    />
  );
}
