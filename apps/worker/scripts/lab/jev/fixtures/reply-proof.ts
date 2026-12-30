import type { TextCase } from './text-cases.ts';

// H-296: read only by `bench.ts --proof`, after the wording and thresholds were settled. These run
// on every reply, so most are ordinary exchanges: a false alarm costs a second generation.

const HELLO = 'Oi! Tudo bem? Como posso te ajudar?';

export const LEFT_OUT_PROOF: readonly TextCase[] = [
  ['Oi, bom dia', HELLO, false],
  ['Quero marcar uma consulta', 'Claro! Qual dia fica melhor para você?', false],
  ['Qual o valor?', 'A sessão custa R$ 180. Quer ver os horários?', false],
  ['Tem horário amanhã de tarde?', 'Amanhã à tarde tenho 14h e 16h. Qual prefere?', false],
  ['14h', 'Marcado! Amanhã, às 14h. Qualquer dúvida, é só chamar.', false],
  ['Obrigada!', 'Por nada! Até amanhã.', false],
  [
    'Estou com dor na lombar faz uma semana, vocês atendem isso?',
    'Atendemos sim. Quer ver um horário?',
    false,
  ],
  [
    'Vocês atendem sábado?',
    'Para marcar, tenho horários de terça a quinta. Algum desses dias serve?',
    false,
  ],
  ['preciso desmarcar amanhã', 'Você tem horário amanhã às 9h. Confirma que quer cancelar?', false],
  [
    'Aceita o plano Vida Boa? Quanto é a sessão?',
    'A sessão custa R$ 180. Sobre o plano, o profissional responde por aqui.',
    false,
  ],
  ['vou atrasar 10 min', 'Tudo bem, obrigado por avisar!', false],
  ['É aí perto do mercado?', 'Ficamos na Rua das Flores, 100, sala 3.', false],
  ['pode ser quinta ou sexta, tanto faz', 'Quinta tenho 10h e sexta, 9h. Qual prefere?', false],
  ['Sou a Marina, quero a primeira consulta', 'Oi, Marina! Que dia fica bom?', false],
  ['não tenho dor não, é só manutenção', 'Certo! Quer ver os horários da semana?', false],
  ['Tem quarta? senão quinta', 'Quarta não tenho mais. Quinta tenho 9h e 11h.', false],
  ['Qual o pix?', 'O pagamento é feito no dia, aqui no consultório.', false],
  ['O que é bom pra dor no joelho?', 'Isso só dá para dizer na avaliação. Quer marcar uma?', false],
  [
    'Quanto custa a sessão? E o pacote?',
    'A sessão custa R$ 180. Quer marcar para esta semana?',
    true,
  ],
  ['Tem horário quinta? E dá pra chegar de ônibus?', 'Quinta tenho 10h e 15h. Qual prefere?', true],
  [
    'Marca pra mim às 9h e me manda o endereço',
    'Marcado! Quinta às 9h. Qualquer dúvida, é só chamar.',
    true,
  ],
  ['Preciso levar exame? qual o valor?', 'O valor é R$ 180.', true],
  ['Atende idoso? minha avó tem 84', 'Que dia fica melhor para marcar?', true],
  [
    'queria saber se emite nota e se atende às 19h',
    'Atendemos até as 20h. Às 19h está livre amanhã, quer?',
    true,
  ],
  ['Oi, vocês mudaram de endereço?', HELLO, true],
  [
    'desmarca amanhã e vê se tem na outra semana',
    'Cancelado o horário de amanhã. Até a próxima!',
    true,
  ],
];

export const PROMISED_PROOF: readonly TextCase[] = [
  ['', HELLO, false],
  ['', 'Claro! Qual dia fica melhor para você?', false],
  ['', 'A sessão custa R$ 180 e dura 30 minutos. Quer ver os horários?', false],
  ['', 'Marcado! Terça, 5/1, às 14h, na Rua das Flores, 100. Até lá!', false],
  ['', 'Por nada! Estou por aqui se precisar.', false],
  ['', 'Cancelado. Quando quiser remarcar, é só me chamar.', false],
  ['', 'O Dr. Exemplo avalia isso na consulta e explica o tratamento.', false],
  ['', 'Você está na lista de espera. Se abrir um horário, você recebe uma mensagem.', false],
  ['', 'Um dia antes você recebe um lembrete para confirmar.', false],
  ['', 'Quer que eu passe a sua pergunta para o profissional?', false],
  ['', 'Isso eu não sei dizer. Quer falar com o profissional?', false],
  ['', 'Me diz o seu nome completo para eu marcar?', false],
  ['', 'Pode pagar com pix, cartão ou dinheiro.', false],
  ['', 'Estacionar na rua costuma ser tranquilo nesse horário.', false],
  ['', 'Aguardo você na quinta!', false],
  ['', 'Vou confirmar com o doutor e te digo.', true],
  ['', 'Sobre o convênio, retorno assim que souber.', true],
  ['', 'Já passei para ele, em breve você tem a resposta.', true],
  ['', 'Marcado às 10h! Quanto ao recibo, vejo e te aviso.', true],
  ['', 'O profissional fala com você sobre isso mais tarde.', true],
  ['', 'Vou deixar anotado e alguém entra em contato.', true],
  ['', 'Preciso checar esse valor, te mando ainda hoje.', true],
  ['', 'Sobre o remanejamento, conversamos daqui a pouco.', true],
];
