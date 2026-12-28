import {
  discountText,
  FEATURE_LABEL,
  formatReais,
  messageTitle,
  parseBusinessProfile,
  SETTING_KEYS,
  SignatureMode,
  settingOf,
  type AgendaExceptions,
  type ConfigGap,
  type ConfigState,
} from '@app/core';

// H-276, H-277: the account as data, the only thing the settings chat knows: what the model reads
// and what backs the numbers of its reply.

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;
const SNIPPET = 300;
const MOST_UNANSWERED = 5;
const UNANSWERED_SNIPPET = 160;
const MINUTES_PER_HOUR = 60;
const NONE = '(nenhum)';

type Rules = ConfigState['rules'];
const windows = (list: readonly { start: string; end: string }[]): string =>
  list.map((one) => `${one.start}-${one.end}`).join(', ');
const lines = (items: readonly string[]): string => items.join('\n') || NONE;

const hoursOf = (rules: Rules): string =>
  WEEKDAYS.map((day, weekday) => {
    const times = windows(rules.filter((rule) => rule.weekday === weekday));
    return `${day} (${String(weekday)}): ${times || 'fechado'}`;
  }).join('\n');

function exceptionsOf({ weekdays, dates, overrides }: AgendaExceptions): string {
  const onRequest = [...weekdays.map((day) => WEEKDAYS[day] ?? ''), ...dates];
  const special = overrides.map((one) => `${one.date}: ${windows(one.windows)}`);
  return `Sob consulta: ${onRequest.join(', ') || NONE}. Datas com horário próprio: ${special.join('; ') || NONE}`;
}

/** An empty list means every service (H-45). */
function servicesOf({ serviceIds }: ConfigState['professionals'][number], state: ConfigState) {
  const names = state.services.filter(({ id }) => serviceIds.includes(id)).map(({ name }) => name);
  return `Serviços que faz: ${names.join(', ') || 'todos'}`;
}

function agendaFacts(state: ConfigState): string {
  const each = state.professionals.map((one) => {
    const who = `Agenda de ${one.name} (id ${one.id})`;
    return `${who}:\n${hoursOf(one.rules)}\n${exceptionsOf(one.exceptions)}\n${servicesOf(one, state)}`;
  });
  return each.join('\n\n') || `Horários de atendimento:\n${hoursOf(state.rules)}`;
}

function toneFacts({ tone }: ConfigState): string {
  const { formality, emoji, length, bookingInvite, greeting, farewell, neverWords } = tone.answers;
  const { expressions, outsideHours, signature, signatureName } = tone.answers;
  const samples = lines(tone.examples.map((one) => `- ${one}`));
  return [
    `formality ${formality}, emoji ${emoji}, length ${length}, bookingInvite ${bookingInvite}, outsideHours ${outsideHours}`,
    `assinatura: ${signature === SignatureMode.name ? signatureName : NONE}; expressões que ele usa: ${expressions.join(', ') || NONE}`,
    `exemplos de como ele escreve:\n${samples}`,
    `cumprimento: ${greeting || NONE}; despedida: ${farewell || NONE}`,
    `palavras proibidas: ${neverWords.join(', ') || NONE}`,
  ].join('\n');
}

function gapFacts(gaps: readonly ConfigGap[]): string {
  const each = gaps.map((gap, index) => {
    const how = gap.ask ? `pergunte: ${gap.ask}` : `só na tela ${gap.link.label}`;
    const weight = gap.blocker ? 'impede ligar o assistente' : 'vale conferir';
    return `${String(index + 1)}. ${gap.text} (${weight}; ${how})`;
  });
  return each.join('\n') || '(nada falta)';
}

const DETAILS = ['whatToBring', 'preparation', 'attire', 'cancellationPolicy'] as const;
function serviceFacts(state: ConfigState): string[] {
  return state.services.map((one) => {
    const details = DETAILS.flatMap((key) => (one[key] ? [`${key}: ${one[key]}`] : []));
    const hidden = one.visibleToPatient ? [] : ['não aparece para o cliente'];
    const base = `- id ${one.id}: ${one.name}, ${String(one.durationMinutes)} min, ${formatReais(one.priceCents)}`;
    return [base, ...hidden, ...details].join('; ');
  });
}

function packageFacts(state: ConfigState): string[] {
  const { packages } = parseBusinessProfile(state.profile.businessProfile);
  return packages.map(({ name, priceCents, sessions }) => {
    const count = sessions ? `, ${String(sessions)} sessões` : '';
    return `- ${name}: ${formatReais(priceCents)}${count}`;
  });
}

const featureFacts = (state: ConfigState): string[] =>
  state.features.map(({ feature, enabled, included, plan }) => {
    const now = enabled ? 'ligado' : 'desligado';
    const outside = `fora do plano, precisa do plano ${plan}`;
    return `- ${feature} (${FEATURE_LABEL[feature]}): ${included ? now : outside}`;
  });

const messageFacts = (state: ConfigState): string[] =>
  state.messages.texts.map(({ key, custom, defaultText }) => {
    const text = custom ?? `(padrão) ${defaultText}`;
    return `- ${key} (${messageTitle(key)}): ${JSON.stringify(text)}`;
  });

const settingFacts = (state: ConfigState): string[] =>
  SETTING_KEYS.map((key) => {
    const setting = settingOf(key);
    return `- ${key} (${setting.title}): ${setting.show(setting.current(state))}`;
  });

/** What makes the assistant answer better, once nothing is missing. */
function tipFacts(state: ConfigState): string[] {
  const profile = parseBusinessProfile(state.profile.businessProfile);
  const tips: [boolean, string][] = [
    [profile.paymentMethods.length === 0, 'Quais formas de pagamento você aceita?'],
    [!profile.insurances && !profile.privateOnly, 'Você atende por convênio ou só particular?'],
    [Boolean(state.place && !state.place.arrivalInstructions), 'Tem estacionamento ou campainha?'],
    [!profile.audience, 'Quem você atende? Crianças, gestantes, idosos?'],
    [!profile.preparation, 'A pessoa precisa levar ou vestir algo?'],
    [state.knowledge.length === 0, 'Que pergunta as pessoas mais fazem antes de marcar?'],
  ];
  return tips.flatMap(([missing, question]) => (missing ? [`- ${question}`] : []));
}

const ids = (list: readonly { id: string; text: string }[]): string =>
  lines(list.map((one) => `- id ${one.id}: ${one.text}`));
const discountFacts = (state: ConfigState): string =>
  ids(
    state.discounts.map((one) => ({
      id: one.id,
      text: `${discountText(one, state)}${one.active ? '' : ' (desligado)'}`,
    })),
  );
const questionFacts = ({ knowledge }: ConfigState): string =>
  ids(
    knowledge.map(({ id, question, answer }) => ({
      id,
      text: `${question} → ${(answer ?? '').slice(0, SNIPPET)}`,
    })),
  );
/** Clients' own words: cut short, and no tag of theirs closes a block. */
const unansweredFacts = ({ unanswered }: ConfigState): string =>
  ids(
    unanswered.slice(0, MOST_UNANSWERED).map(({ id, question, count }) => ({
      id,
      text: `${question.replace(/[<>\s]+/g, ' ').slice(0, UNANSWERED_SNIPPET)} (${String(count)}x)`,
    })),
  );
const placeFacts = ({ places }: ConfigState): string =>
  ids(
    places.map(({ id, name, address, arrivalInstructions }) => {
      const arrival = arrivalInstructions ? [`Como chegar: ${arrivalInstructions}`] : [];
      return { id, text: [`${name}, ${address ?? ''}`, ...arrival].join('. ') };
    }),
  );
/** The form's state only: an answer never comes near here (H-81). */
const anamnesisFacts = ({ anamnesis: { questions } }: ConfigState): string =>
  questions?.length
    ? `${String(questions.length)} perguntas salvas`
    : 'nenhuma pergunta salva; para ligar, ele escolhe as perguntas na tela anamnesis';
const playbookFacts = ({ playbook }: ConfigState): string =>
  lines(playbook.map(({ text, enabled }) => `- ${text}${enabled ? '' : ' (desligada)'}`));

export function configFacts(state: ConfigState, gaps: readonly ConfigGap[]): string {
  const { name, cancelNoticeMinutes: notice } = state.profile;
  const hours = Math.round(notice / MINUTES_PER_HOUR);
  return [
    `Hoje: ${state.today}.`,
    `O que falta:\n${gapFacts(gaps)}`,
    `Vale melhorar:\n${lines(tipFacts(state))}`,
    `Serviços:\n${lines(serviceFacts(state))}`,
    `Pacotes:\n${lines(packageFacts(state))}`,
    `Descontos:\n${discountFacts(state)}`,
    agendaFacts(state),
    `Folgas marcadas:\n${ids(state.timeOffs)}`,
    `Juntar com os horários já marcados: ${state.nearVisits ? 'ligado' : 'desligado'}`,
    `Perguntas e respostas:\n${questionFacts(state)}`,
    `Perguntas de clientes que o assistente não soube responder:\n${unansweredFacts(state)}`,
    `Nome do consultório: ${name}. Aviso mínimo para desmarcar: ${String(notice)} min (${String(hours)} h).`,
    `Endereço: ${state.place?.address ?? NONE}. Como chegar: ${state.place?.arrivalInstructions ?? '(nada)'}`,
    `Todos os endereços:\n${placeFacts(state)}`,
    `Tom de voz:\n${toneFacts(state)}`,
    `Orientações ao assistente (até 8):\n${playbookFacts(state)}`,
    `Anamnese: ${anamnesisFacts(state)}`,
    `Recursos:\n${lines(featureFacts(state))}`,
    `Mensagens automáticas:\n${lines(messageFacts(state))}`,
    `Ajustes:\n${lines(settingFacts(state))}`,
  ].join('\n\n');
}
