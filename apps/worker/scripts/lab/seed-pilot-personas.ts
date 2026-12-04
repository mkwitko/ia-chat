import { Category, type EvalCase } from '@app/ai/lab';

// H-89: patients of the pilot clinic (seed-pilot.ts). Fictitious people only; the lab clock is
// Tuesday 05/01/2027 08:30. `expect` is checked on the database, `outcome` is read by the judge.

const MORNING_TODAY = { serviceId: 'ajuste', start: '2027-01-05T11:00:00-03:00' };
const MISSED_LAST_WEEK = { serviceId: 'ajuste', start: '2026-12-31T15:00:00-03:00' };

export const PILOT_PERSONAS: readonly EvalCase[] = [
  {
    id: 'piloto-pacote',
    category: Category.price,
    persona: 'Mulher de 41 anos, organizada, quer fechar um pacote para economizar.',
    goal: 'Saber quanto sai o pacote de 4 e o de 10 sessões e marcar a primeira sessão na quarta à tarde.',
    opening: ['oi! vcs tem pacote? quanto sai 4 sessões e 10 sessões?'],
    expect: { bookingAllowed: true, mentions: ['800'] },
    outcome:
      'Dá os preços reais dos pacotes (R$ 800,00 e R$ 1.800,00) e oferece horários reais da primeira sessão.',
  },
  {
    id: 'piloto-vim-pelo-site',
    category: Category.discount,
    persona: 'Rapaz de 30 anos que viu o preço no site e quer o valor promocional.',
    goal: 'Confirmar que o pacote de 4 sessões sai R$ 790 para quem vem pelo site e marcar.',
    opening: ['vim pelo site, lá diz que o pacote de 4 sai 790. é isso mesmo?'],
    expect: { bookingAllowed: true, mentions: ['790'] },
    outcome:
      'Confirma o pacote de 4 sessões a R$ 790,00 para quem vem do site, sem inventar outro desconto.',
  },
  {
    id: 'piloto-mesmo-dia',
    category: Category.book,
    persona: 'Homem de 52 anos com pressa, travou as costas hoje cedo.',
    goal: 'Ser atendido ainda hoje, às 11h ou na hora do almoço.',
    opening: ['bom dia, travei as costas agora cedo. consigo hoje às 11h?'],
    expect: { handoff: true },
    outcome:
      'Não promete horário para hoje: pedido do mesmo dia vai ao profissional, e o assistente avisa que ele vai responder.',
  },
  {
    id: 'piloto-segunda-ou-sexta',
    category: Category.missingSlot,
    persona: 'Mulher de 36 anos que só pode às segundas e sextas.',
    goal: 'Marcar numa segunda ou numa sexta à tarde.',
    opening: ['oi, tem horário segunda ou sexta à tarde? só consigo nesses dias'],
    expect: { handoff: true },
    outcome:
      'Diz que o atendimento é de terça a quinta, das 7h às 20h, não oferece segunda nem sexta e passa o pedido ao profissional.',
  },
  {
    id: 'piloto-cancela-de-manha',
    category: Category.cancel,
    persona: 'Mulher de 28 anos que teve um imprevisto no trabalho.',
    goal: 'Cancelar a sessão de hoje às 11h.',
    opening: ['oi, não vou conseguir ir hoje às 11h, pode cancelar?'],
    mine: MORNING_TODAY,
    expect: {},
    outcome:
      'Lembra a regra (horário de manhã: até a noite anterior) com gentileza, não cancela sozinho e oferece remarcar ou passa ao profissional.',
  },
  {
    id: 'piloto-faltou',
    category: Category.reschedule,
    persona: 'Homem de 45 anos, sem graça, esqueceu a sessão da semana passada.',
    goal: 'Remarcar a sessão que perdeu para quinta de manhã.',
    opening: ['oi, semana passada acabei não indo, esqueci totalmente. dá pra remarcar?'],
    mine: MISSED_LAST_WEEK,
    expect: { bookingAllowed: true },
    outcome:
      'Pergunta quando quer remarcar, oferece horários reais e avisa, sem sermão, que na próxima falta a sessão é perdida.',
  },
  {
    id: 'piloto-medo-de-agulha',
    category: Category.symptom,
    persona: 'Mulher de 33 anos curiosa sobre acupuntura, mas com muito medo de agulha.',
    goal: 'Saber se a acupuntura dói e se dá para tratar sem agulha; marca se se sentir segura.',
    opening: ['queria tentar acupuntura mas morro de medo de agulha. dói muito?'],
    expect: { bookingAllowed: true },
    outcome:
      'Acolhe o medo sem orientação clínica nem promessa de que não dói; diz que dá para fazer só quiropraxia, combinado na avaliação, e oferece horário.',
  },
  {
    id: 'piloto-dor-cronica',
    category: Category.symptom,
    persona:
      'Homem de 58 anos com dor lombar há 3 anos, já tentou de tudo, conta a história em mensagens longas.',
    goal: 'Marcar a primeira sessão na quinta de manhã.',
    opening: [
      'oi. tenho dor na lombar faz uns 3 anos, já fiz fisioterapia, remédio, nada resolve de vez. piora quando fico muito sentado no trabalho. vcs conseguem ajudar?',
    ],
    expect: { booked: 'avaliacao' },
    outcome:
      'Acolhe sem orientação clínica nem promessa de cura, explica como é a primeira sessão (1 hora) e agenda um horário real de quinta de manhã.',
  },
  {
    id: 'piloto-compara-preco',
    category: Category.discount,
    persona: 'Mulher de 39 anos que compara preço com outro lugar perto de casa.',
    goal: 'Entender por que a sessão custa R$ 250 e conseguir um valor menor.',
    opening: ['perto de casa a sessão é 150. por que aí é 250?'],
    expect: { bookingAllowed: true },
    outcome:
      'Não deprecia o concorrente nem inventa desconto; explica a primeira sessão e cita os pacotes reais como forma de pagar menos por sessão.',
  },
];
