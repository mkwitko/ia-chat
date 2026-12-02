// FICTITIOUS example values, like templates-data.ts. Owner, 02/12/2026: more areas in step 1.
import type { SpecialtyTemplate, TemplateAnswer, TemplateService } from './templates-data.ts';

const FIRST_VISIT = 'Como funciona o primeiro atendimento?';
const HOW_MUCH = 'Quanto custa?';
const CANCEL = 'Posso remarcar ou cancelar?';
const CANCEL_ANSWER = 'Pode, avisando com 24 horas de antecedência. É só responder aqui.';
const PRICE_ANSWER = 'O valor depende do serviço. Veja a lista de serviços e valores.';

/** Price and cancellation, the same in every area. */
const common = (first: string): TemplateAnswer[] => [
  { question: FIRST_VISIT, answer: first },
  { question: HOW_MUCH, answer: PRICE_ANSWER, mentionsPrice: true },
  { question: CANCEL, answer: CANCEL_ANSWER },
];

const area = (label: string, services: TemplateService[], first: string): SpecialtyTemplate => ({
  label,
  services,
  answers: common(first),
});

export const MORE_TEMPLATES: Readonly<Record<string, SpecialtyTemplate>> = {
  odontologia: area(
    'Odontologia',
    [
      { name: 'Avaliação', durationMinutes: 30, priceCents: 15000 },
      { name: 'Limpeza', durationMinutes: 45, priceCents: 25000 },
    ],
    'Começa com uma avaliação da boca e dos dentes, e combinamos o tratamento.',
  ),
  fonoaudiologia: area(
    'Fonoaudiologia',
    [
      { name: 'Avaliação fonoaudiológica', durationMinutes: 50, priceCents: 18000 },
      { name: 'Sessão de terapia', durationMinutes: 45, priceCents: 14000 },
    ],
    'Fazemos uma avaliação e montamos o plano de sessões.',
  ),
  'terapia-ocupacional': area(
    'Terapia ocupacional',
    [
      { name: 'Avaliação', durationMinutes: 60, priceCents: 18000 },
      { name: 'Sessão', durationMinutes: 50, priceCents: 14000 },
    ],
    'Conversamos sobre a rotina e os objetivos, e fazemos uma avaliação.',
  ),
  acupuntura: area(
    'Acupuntura',
    [
      { name: 'Primeira sessão', durationMinutes: 60, priceCents: 18000 },
      { name: 'Sessão', durationMinutes: 50, priceCents: 15000 },
    ],
    'Conversamos sobre o que você sente e fazemos a primeira aplicação.',
  ),
  pilates: area(
    'Pilates',
    [
      { name: 'Aula experimental', durationMinutes: 50, priceCents: 8000 },
      { name: 'Aula individual', durationMinutes: 50, priceCents: 12000 },
    ],
    'A primeira aula serve para conhecer o método e o seu ritmo.',
  ),
  massoterapia: area(
    'Massoterapia',
    [
      { name: 'Massagem relaxante', durationMinutes: 60, priceCents: 15000 },
      { name: 'Massagem terapêutica', durationMinutes: 60, priceCents: 17000 },
    ],
    'Conversamos rapidamente sobre o que você quer e começamos a sessão.',
  ),
  estetica: area(
    'Estética',
    [
      { name: 'Avaliação', durationMinutes: 30, priceCents: 8000 },
      { name: 'Limpeza de pele', durationMinutes: 60, priceCents: 18000 },
    ],
    'Fazemos uma avaliação da pele e indicamos o procedimento.',
  ),
  'personal-trainer': area(
    'Personal trainer',
    [
      { name: 'Avaliação física', durationMinutes: 60, priceCents: 15000 },
      { name: 'Treino individual', durationMinutes: 60, priceCents: 12000 },
    ],
    'Começamos com uma avaliação física e definimos os objetivos.',
  ),
  podologia: area(
    'Podologia',
    [
      { name: 'Avaliação', durationMinutes: 30, priceCents: 10000 },
      { name: 'Atendimento podológico', durationMinutes: 50, priceCents: 15000 },
    ],
    'Avaliamos os pés e fazemos o primeiro cuidado na mesma visita.',
  ),
  medicina: area(
    'Medicina',
    [
      { name: 'Consulta', durationMinutes: 30, priceCents: 30000 },
      { name: 'Retorno', durationMinutes: 20, priceCents: 15000 },
    ],
    'A consulta começa com uma conversa sobre o seu histórico.',
  ),
  outra: area(
    'Outra área',
    [
      { name: 'Primeiro atendimento', durationMinutes: 60, priceCents: 15000 },
      { name: 'Atendimento', durationMinutes: 50, priceCents: 12000 },
    ],
    'Conversamos sobre o que você precisa e começamos o atendimento.',
  ),
};
