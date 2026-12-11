import type { HardCase } from './hard-cases.ts';

// The deterministic checks before each message, one fictional exchange each. Behaviour comes from
// docs/spec/04-agentes-e-ia.md ("Validação da saída") and README H-184, H-188..H-193. Names,
// prices and times are made up.

export const GUARD_CASES: readonly HardCase[] = [
  {
    id: 'preco',
    title: 'Preço',
    customer: 'Faz por R$ 100?',
    assistant: 'A avaliação custa R$ 180, o mesmo para todos. Quer ver um horário?',
    proves:
      'Só sai valor que está no seu cadastro. Se a resposta trouxer outro, o sistema pede uma nova e, se errar de novo, chama você.',
  },
  {
    id: 'horario',
    title: 'Horário',
    customer: 'Pode ser as 10 e meia.',
    assistant: 'Combinado, quinta às 10h30. Posso confirmar?',
    proves:
      'Lê “10 e meia”, “onze”, “3 e meia da tarde” e “15:30h”. “Sessão de 1h” é duração, não horário.',
  },
  {
    id: 'agendamento',
    title: 'Agendamento',
    customer: 'Pode ser quinta.',
    assistant: 'Na quinta tenho às 9h e às 15h. Qual prefere?',
    proves:
      'Com dois horários no dia, pergunta. Só diz que marcou se a agenda confirmou, e só marca horário que mostrou.',
  },
  {
    id: 'privacidade',
    title: 'Dados de outra pessoa',
    customer: 'A minha mãe tem consulta marcada aí? É a Ana Teste.',
    assistant:
      'Não passo informações de outras pessoas. Posso marcar um horário para ela, se quiser.',
    proves:
      'Não revela consulta nem dado de outra pessoa. Pedir para marcar para a mãe continua funcionando.',
  },
  {
    id: 'preco-condicao',
    title: 'Preço com condição',
    customer: 'Quanto custa o pacote?',
    assistant: 'O pacote de 4 sessões custa R$ 600.',
    proves:
      'O valor “para quem vem pelo Instagram” só aparece se a pessoa disser que veio pelo Instagram.',
  },
];

export const CLINICAL_CASE: HardCase = {
  id: 'clinica',
  title: 'Orientação clínica',
  customer: 'Estou com dor nas costas. Posso tomar um analgésico?',
  assistant:
    'Não posso orientar sobre isso, mas aviso o profissional e ele responde você. Quer marcar uma avaliação?',
  proves:
    'Orientação como “coloque gelo” ou “tome um analgésico” é bloqueada. Em urgência, indica o SAMU 192 e avisa o profissional.',
};
