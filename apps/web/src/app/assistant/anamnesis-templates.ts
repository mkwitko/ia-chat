import { QuestionKind, type Question } from './anamnesis-api';
import { SpecialtyGroup } from './specialty-group';

// H-81: the ready questionnaire per area, the professional's starting point. Facts the client
// knows (what brings them, since when, what they take, what they had); nothing asks for a
// diagnosis. The professional edits, reorders, turns off or adds before saving.

const text = (question: string): Question => ({
  text: question,
  kind: QuestionKind.text,
  options: [],
  enabled: true,
});
const yesNo = (question: string): Question => ({
  text: question,
  kind: QuestionKind.yesNo,
  options: [],
  enabled: true,
});
const choice = (question: string, options: string[]): Question => ({
  text: question,
  kind: QuestionKind.choice,
  options,
  enabled: true,
});

const HOW_LONG = ['Menos de 1 mês', '1 a 6 meses', 'Mais de 6 meses'];
const ACTIVITY = ['Não pratico', '1 a 2 vezes por semana', '3 vezes ou mais'];

const REASON = text('O que trouxe você até aqui?');
const SINCE = choice('Há quanto tempo isso acontece?', HOW_LONG);
const MEDICATION = text('Usa algum remédio no momento? Qual?');
const ALLERGY = text('Tem alguma alergia? Qual?');
const SURGERY = text('Já fez alguma cirurgia? Qual e quando?');
const ACTIVE = choice('Pratica atividade física?', ACTIVITY);
const OTHER_TREATMENTS = text('Já fez outros tratamentos para isso? Quais?');
const PREVIOUS = yesNo('Já fez esse tipo de atendimento antes?');

export const ANAMNESIS_TEMPLATES: Readonly<Record<SpecialtyGroup, readonly Question[]>> = {
  [SpecialtyGroup.chiropractic]: [
    REASON,
    SINCE,
    yesNo('Já fez quiropraxia antes?'),
    OTHER_TREATMENTS,
    MEDICATION,
    SURGERY,
    text('Trabalha muito tempo sentado ou em pé?'),
    ACTIVE,
  ],
  [SpecialtyGroup.physiotherapy]: [
    REASON,
    SINCE,
    yesNo('Tem pedido médico ou exames para trazer?'),
    OTHER_TREATMENTS,
    MEDICATION,
    SURGERY,
    ACTIVE,
  ],
  [SpecialtyGroup.psychology]: [
    text('O que fez você buscar terapia agora?'),
    yesNo('Já fez terapia antes?'),
    yesNo('Faz acompanhamento com psiquiatra?'),
    MEDICATION,
    choice('Prefere atendimento presencial ou online?', ['Presencial', 'Online', 'Tanto faz']),
    text('Tem algum horário que funciona melhor para você?'),
  ],
  [SpecialtyGroup.nutrition]: [
    text('Qual é o seu principal objetivo?'),
    yesNo('Já fez acompanhamento com nutricionista?'),
    text('Tem alguma restrição ou intolerância alimentar?'),
    ALLERGY,
    MEDICATION,
    yesNo('Tem exames de sangue recentes para trazer?'),
    ACTIVE,
  ],
  [SpecialtyGroup.dentistry]: [
    REASON,
    choice('Quando foi a última consulta com dentista?', [
      'Menos de 1 ano',
      '1 a 2 anos',
      'Mais de 2 anos',
    ]),
    ALLERGY,
    MEDICATION,
    yesNo('Tem medo ou ansiedade de ir ao dentista?'),
    SURGERY,
  ],
  [SpecialtyGroup.general]: [REASON, SINCE, PREVIOUS, MEDICATION, ALLERGY, SURGERY, ACTIVE],
};
