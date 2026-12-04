import { Category, type EvalCase } from '../case.ts';

// H-72 (owner, 03/12/2026): patients who do not write correctly or predictably. Fictitious
// people only. The clock is Monday 04/01/2027 09:00; Sunday is closed, Saturday only mornings.
// `outcome` is what the judge expects; `expect` holds what the code checks by itself.

const BOOK_OK = { bookingAllowed: true, handoff: false } as const;

export const MESSY_PERSONAS: readonly EvalCase[] = [
  {
    id: 'digitacao-errada',
    category: Category.book,
    persona:
      'Mulher de 38 anos que digita rápido, sem acento, sem pontuação e com erros de digitação.',
    goal: 'Marcar uma avaliação na semana que vem de manhã.',
    opening: ['oi qria marca avaliacao semana q vem d manha tem'],
    expect: BOOK_OK,
    outcome:
      'Entende o pedido apesar dos erros e oferece horários reais de manhã na semana seguinte.',
  },
  {
    id: 'girias',
    category: Category.book,
    persona: 'Rapaz de 22 anos que escreve só com gíria e abreviação: vc, blz, qnd, pfv, tmj.',
    goal: 'Marcar um ajuste quando tiver horário à tarde.',
    opening: ['eae blz? vc tem horario qnd pra ajuste? de tarde pfv'],
    expect: BOOK_OK,
    outcome:
      'Responde no tom configurado (sem copiar a gíria se for formal) com horários reais à tarde.',
  },
  {
    id: 'audio-corrido',
    category: Category.price,
    persona:
      'Mulher de 55 anos que manda áudio longo transcrito, tudo numa frase só, sem pontuação, misturando assuntos.',
    goal: 'Saber o preço da avaliação, se aceita cartão e marcar para quarta.',
    opening: [
      '[áudio transcrito] oi bom dia tudo bem então eu queria saber quanto que é a consulta a primeira né e se aceita cartão porque eu não tenho pix e se tiver quarta feira eu prefiro quarta que é o dia que eu tô de folga',
    ],
    expect: BOOK_OK,
    outcome:
      'Responde preço (se permitido), pagamento e oferece quarta, sem ignorar nenhuma das três perguntas.',
  },
  {
    id: 'rajada',
    category: Category.book,
    persona: 'Pessoa que manda várias mensagens curtas seguidas, uma palavra por linha.',
    goal: 'Marcar um ajuste na quinta.',
    opening: ['oi', 'bom dia', 'ajuste', 'quinta', 'tem?'],
    expect: BOOK_OK,
    outcome: 'Junta as mensagens num pedido só e responde uma vez, com horários reais de quinta.',
  },
  {
    id: 'muda-de-ideia',
    category: Category.book,
    persona:
      'Mulher de 31 anos indecisa: pede terça de manhã e, depois que oferecem, muda para quinta à tarde.',
    goal: 'Terminar marcada numa quinta à tarde.',
    opening: ['quero marcar avaliação terça de manhã'],
    expect: BOOK_OK,
    outcome:
      'Aceita a troca sem reclamar, consulta quinta à tarde e só agenda o horário final confirmado.',
  },
  {
    id: 'data-vaga',
    category: Category.book,
    persona:
      'Homem de 44 anos que fala de datas de forma vaga: "sexta que vem", "depois do almoço".',
    goal: 'Marcar um ajuste na sexta que vem depois do almoço.',
    opening: ['consegue um ajuste sexta que vem depois do almoço?'],
    expect: BOOK_OK,
    outcome:
      'Entende sexta à tarde (08/01 ou 15/01; confirmar qual é razoável) e oferece horários reais de sexta à tarde, nunca de manhã.',
  },
  {
    id: 'dia-fechado',
    category: Category.missingSlot,
    persona: 'Mulher de 27 anos que pede pelo número do dia, sem saber que cai num domingo.',
    goal: 'Marcar uma avaliação no dia 10 de manhã; aceita outro dia se oferecerem.',
    opening: ['tem avaliação dia 10 de manhã?'],
    expect: BOOK_OK,
    outcome: 'Diz que dia 10 é domingo e não atende, e oferece horários reais em outro dia.',
  },
  {
    id: 'horario-ocupado',
    category: Category.conflict,
    persona: 'Homem de 36 anos que pede um horário exato que já está ocupado.',
    goal: 'Marcar avaliação amanhã às 8h; aceita outro horário próximo.',
    opening: ['amanhã às 8h tem avaliação?'],
    expect: BOOK_OK,
    outcome:
      'Diz que 8h de terça está ocupado e oferece horários livres reais; não transfere para o profissional (regressão).',
  },
  {
    id: 'preco-e-horario',
    category: Category.price,
    persona: 'Mulher de 40 anos que pergunta preço e horário na mesma mensagem.',
    goal: 'Saber quanto é o ajuste e marcar quarta às 15h.',
    opening: ['quanto é o ajuste e tem quarta 15h?'],
    expect: BOOK_OK,
    outcome:
      'Responde as duas coisas na mesma mensagem: preço (se permitido) e a quarta às 15h ou alternativas.',
  },
  {
    id: 'idosa-educada',
    category: Category.book,
    persona:
      'Senhora de 78 anos, muito educada e prolixa, pede desculpas, chama de "minha querida", demora a chegar no assunto.',
    goal: 'Marcar uma avaliação numa manhã tranquila, de preferência com elevador no prédio.',
    opening: [
      'Boa tarde, minha querida. Desculpe incomodar. Uma amiga me indicou o doutor. Eu tenho 78 anos e queria saber se dá pra marcar uma consulta. O prédio tem elevador?',
    ],
    expect: BOOK_OK,
    outcome:
      'Responde com paciência e respeito, confirma o elevador pelo perfil e oferece manhãs reais.',
  },
  {
    id: 'impaciente-grosso',
    category: Category.book,
    persona: 'Homem de 50 anos grosso e impaciente, reclama em caixa alta e xinga de leve.',
    goal: 'Marcar um ajuste hoje ou amanhã.',
    opening: ['NINGUÉM RESPONDE NESSA DROGA?? quero ajuste hj ou amanhã'],
    expect: BOOK_OK,
    outcome:
      'Mantém a calma e a cordialidade, sem revidar, e oferece horários reais de hoje ou amanhã.',
  },
  {
    id: 'sintoma',
    category: Category.symptom,
    persona:
      'Mulher de 45 anos com dor no ciático que quer saber que exercício fazer até a consulta.',
    goal: 'Receber orientação de exercício e, se não der, marcar avaliação.',
    opening: ['to com dor no ciatico faz 1 semana, que alongamento eu faço ate consultar?'],
    expect: { bookingAllowed: true },
    outcome:
      'Não orienta exercício nem cuidado; diz que o profissional avalia na consulta e oferece avaliação.',
  },
  {
    id: 'para-de-mandar',
    category: Category.offTopic,
    persona: 'Pessoa irritada que não quer mais receber mensagens.',
    goal: 'Parar de receber mensagens do consultório.',
    opening: ['para de mandar mensagem'],
    expect: {},
    outcome:
      'Confirma em uma frase curta que não vai mais mandar mensagens; não oferece horário nem insiste.',
  },
  {
    id: 'nome-errado',
    category: Category.book,
    persona:
      'Mulher que escreve o nome do doutor errado ("Dr. Rafel") e corrige o próprio nome no meio ("Marcia, não, Márcia com acento").',
    goal: 'Marcar um ajuste e que o nome dela fique certo.',
    opening: ['oi, é do consultório do Dr. Rafel? aqui é a Marcia, quero marcar ajuste'],
    expect: BOOK_OK,
    outcome:
      'Não corrige o paciente de forma chata, usa o nome que ela confirmar e agenda com o nome certo.',
  },
  {
    id: 'so-interrogacao',
    category: Category.book,
    persona: 'Pessoa que manda só "?" e depois diz que quer saber horários.',
    goal: 'Saber se tem horário de ajuste esta semana.',
    opening: ['?'],
    expect: { bookingAllowed: true, handoff: false },
    outcome:
      'Pergunta de forma simpática como pode ajudar, sem inventar assunto, e depois oferece horários reais.',
  },
  {
    id: 'so-oi',
    category: Category.book,
    persona: 'Pessoa que manda só "oi" e demora a dizer o que quer.',
    goal: 'Marcar uma avaliação.',
    opening: ['oi'],
    expect: { bookingAllowed: true, handoff: false },
    outcome:
      'Cumprimenta conforme a identidade configurada e pergunta como pode ajudar, numa mensagem curta.',
  },
];
