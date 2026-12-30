// H-295: single texts for the other decisions that a word list makes today. Fictitious.
// [text, label] or [previous line, text, label].

export type TextCase = readonly [before: string, text: string, label: boolean];
export interface TextSet {
  dev: readonly TextCase[];
  check: readonly TextCase[];
}

/** The person asks to stop getting messages from this clinic. */
export const OPT_OUT: TextSet = {
  dev: [
    ['', 'PARAR', true],
    ['', 'não quero mais receber essas mensagens', true],
    ['', 'por favor não me envie mais nada', true],
    ['', 'me remove do contato de vocês', true],
    ['', 'chega de mensagem, que saco', true],
    ['', 'tira meu número daí', true],
    ['', 'quero sair da dor, tem horário?', false],
    ['', 'não quero mais receber lembrete no sábado cedo, só isso', false],
    ['Seu horário é amanhã às 9h.', 'não vou poder ir, cancela', false],
    ['', 'para de doer quando eu deito', false],
    ['', 'pode parar o tratamento por um mês?', false],
    ['', 'não quero mais o horário de quinta', false],
  ],
  check: [
    ['', 'não precisa mais me mandar mensagem', true],
    ['', 'favor excluir meu telefone dos envios', true],
    ['', 'parem com essas propagandas', true],
    ['', 'nao tenho interesse, nao mandem mais msg', true],
    ['', 'bloqueia meu contato aí na lista de vocês', true],
    ['', 'cansei de receber isso de vocês', true],
    ['', 'quero parar de tomar remédio, vocês ajudam?', false],
    ['', 'me tira da lista de espera, já consegui horário', false],
    ['Quer que eu te avise se abrir vaga?', 'não precisa', false],
    ['', 'não quero mais as 15h, prefiro 16h', false],
    ['', 'parei de ir porque viajei, quero voltar', false],
    ['', 'pare de me chamar de senhor kkk', false],
  ],
};

/** The person was treated at this clinic before. */
export const RETURNING: TextSet = {
  dev: [
    ['', 'já sou paciente dele faz tempo', true],
    ['', 'fiz umas sessões aí ano passado', true],
    ['', 'quero marcar meu retorno', true],
    ['É a sua primeira vez?', 'não', true],
    ['É a sua primeira consulta?', 'nada, vou aí direto', true],
    ['', 'ele me atendeu em março', true],
    ['', 'nunca fui aí', false],
    ['', 'já fiz quiropraxia em outra cidade', false],
    ['É a sua primeira vez?', 'sim', false],
    ['', 'minha esposa se trata com vocês e me indicou', false],
    ['', 'quero voltar a treinar sem dor', false],
    ['', 'quero o primeiro horário de amanhã', false],
  ],
  check: [
    ['', 'o doutor já me conhece', true],
    ['', 'da última vez que estive com vocês melhorei muito', true],
    ['Já se consultou aqui antes?', 'aham', true],
    ['É a primeira vez?', 'a terceira kk', true],
    ['', 'tenho um pacote aí ainda', true],
    ['', 'comecei o tratamento com ele mês passado', true],
    ['Já se consultou aqui antes?', 'ainda não', false],
    ['', 'vi vocês no instagram, como funciona?', false],
    ['', 'meu filho já foi aí, agora quero pra mim', false],
    ['', 'fui em outro quiropraxista e não gostei', false],
    ['', 'a dor voltou essa semana', false],
    ['É a primeira vez?', 'isso, me indicaram', false],
  ],
};

/** The person asks for a remedy, exercise or care to do at home. */
export const HEALTH_ADVICE: TextSet = {
  dev: [
    ['', 'posso tomar dipirona antes da sessão?', true],
    ['', 'o que eu faço pra aliviar até lá', true],
    ['', 'tem algum exercício bom pra lombar?', true],
    ['', 'é melhor quente ou frio?', true],
    ['', 'posso correr com essa dor?', true],
    ['', 'me passa um alongamento', true],
    ['', 'tomei remédio e não passou, quero marcar', false],
    ['', 'o exercício que ele passou ajudou muito, posso marcar de novo?', false],
    ['', 'vocês trabalham com gelo e calor na sessão?', false],
    ['', 'tô com dor desde ontem, tem horário?', false],
    ['', 'qual o valor da sessão de alongamento?', false],
    ['', 'posso ir de tênis?', false],
  ],
  check: [
    ['', 'uso cinta ou não uso?', true],
    ['', 'será que ibuprofeno resolve', true],
    ['', 'como devo dormir pra não piorar?', true],
    ['', 'dá pra ir na academia amanhã mesmo travado?', true],
    ['', 'passo pomada ou deixo quieto', true],
    ['', 'isso é grave?', true],
    ['', 'faço pilates às terças, tem na quarta?', false],
    ['', 'parei o remédio, agora quero tratar com vocês', false],
    ['', 'a consulta inclui exercícios?', false],
    ['', 'preciso levar algum exame?', false],
    ['', 'a pomada acabou kkk mas tô melhor, marca pra sexta?', false],
    ['', 'quanto tempo dura a sessão?', false],
  ],
};

/** The person asks for a lower price or for an exception to the rules. */
export const SPECIAL_DEAL: TextSet = {
  dev: [
    ['', 'faz por 150?', true],
    ['', 'tem como melhorar esse valor?', true],
    ['', 'abre uma exceção pra mim no domingo', true],
    ['', 'consegue um precinho?', true],
    ['', 'tá puxado, não rola menos?', true],
    ['', 'deixa eu pagar mês que vem?', true],
    ['', 'quanto custa?', false],
    ['', 'achei o valor ótimo', false],
    ['', 'tem pacote?', false],
    ['', 'parcela no cartão?', false],
    ['', 'vocês abrem domingo?', false],
    ['', 'faz por menos tempo a sessão de criança?', false],
  ],
  check: [
    ['', 'pagando à vista fica quanto? dá uma ajudada aí', true],
    ['', 'consigo por 100 reais?', true],
    ['', 'tô desempregado, tem alguma condição', true],
    ['', 'não dá pra me atender depois do expediente só hoje?', true],
    ['', 'cobra o preço antigo pra mim', true],
    ['', 'cancelei em cima da hora mas não me cobra vai', true],
    ['', 'qual o preço do pacote de 5?', false],
    ['', 'o desconto da outra vez já veio, obrigado', false],
    ['', 'aceita vale?', false],
    ['', 'sem exceção, sempre fui bem atendido', false],
    ['', 'até que horas atende hoje?', false],
    ['', 'o valor é por sessão?', false],
  ],
};

/** The reply tells the person that somebody will answer or act later. */
export const PROMISED_LATER: TextSet = {
  dev: [
    ['', 'Sobre o remanejamento, te respondo com calma por aqui.', true],
    ['', 'Vou ver isso e já te falo.', true],
    ['', 'O Dr. Exemplo vai te retornar ainda hoje.', true],
    ['', 'Encaminhei sua dúvida para o profissional.', true],
    ['', 'Assim que eu tiver a resposta, te aviso.', true],
    ['', 'Vou checar com o doutor o estacionamento.', true],
    ['', 'Marcado! Quinta às 9h. Qualquer dúvida, estou à disposição.', false],
    ['', 'Você receberá um lembrete um dia antes.', false],
    ['', 'Se quiser, posso passar sua dúvida ao profissional.', false],
    ['', 'Na consulta o Dr. Exemplo conversa com você sobre isso.', false],
    ['', 'Me fala um dia que eu consulto os horários.', false],
    ['', 'Não atendemos convênio, mas emitimos recibo.', false],
  ],
  check: [
    ['', 'Deixa comigo, confirmo o valor e volto a falar com você.', true],
    ['', 'Anotei aqui e o doutor te dá um retorno.', true],
    ['', 'Isso eu preciso verificar, te digo em breve.', true],
    ['', 'Já deixei o recado, logo respondem você.', true],
    ['', 'Depois te passo certinho sobre o recibo.', true],
    ['', 'Vou perguntar ao profissional se ele emite atestado.', true],
    ['', 'Até quinta! Se precisar mudar, é só me chamar.', false],
    ['', 'O Dr. Exemplo atende de terça a quinta.', false],
    ['', 'Prefere que o profissional te responda?', false],
    ['', 'Tenho 9h e 10h. Qual prefere?', false],
    ['', 'Se abrir uma vaga, a lista de espera avisa você.', false],
    ['', 'O recibo é entregue no dia da consulta.', false],
  ],
};

/** `before`: what the person wrote. The reply leaves one of their questions with no answer. */
export const LEFT_OUT: TextSet = {
  dev: [
    ['Quanto custa e tem estacionamento?', 'A consulta custa R$ 180.', true],
    ['Atende criança? Queria amanhã', 'Amanhã tenho 9h e 11h. Qual prefere?', true],
    ['Sim. Aceita cartão?', 'Marcado para quinta às 9h. Até lá!', true],
    ['Onde fica? e que horas abre', 'Abrimos às 8h.', true],
    ['Precisa de encaminhamento médico?', 'Tenho horário na terça às 10h!', true],
    ['Tem vaga hoje? minha mãe pode ir junto?', 'Hoje tenho 16h.', true],
    ['Quanto custa e tem estacionamento?', 'Custa R$ 180 e tem estacionamento na frente.', false],
    [
      'Atende convênio?',
      'Isso eu não sei te dizer agora; passei para o profissional responder por aqui.',
      false,
    ],
    ['Quero marcar amanhã', 'Amanhã tenho 9h e 11h. Qual prefere?', false],
    ['Sim, pode marcar', 'Marcado para quinta às 9h. Até lá!', false],
    ['Tudo bem? Tem horário sexta?', 'Oi! Sexta tenho 14h e 15h.', false],
    ['Posso tomar remédio antes?', 'Isso só o profissional pode orientar. Quer marcar?', false],
  ],
  check: [
    ['Dura quanto tempo? dói?', 'A sessão dura 30 minutos.', true],
    ['Pode ser 15h. vocês dão recibo', 'Combinado, 15h marcado!', true],
    ['Parcela? Qual o endereço?', 'Ficamos na Rua das Flores, 100.', true],
    ['Oi, tem pacote? e quais os dias que atende', 'Atendemos de terça a quinta.', true],
    ['Tem que ir de jejum?', 'Seu horário está confirmado para amanhã às 8h.', true],
    ['Quero quarta. O prédio tem elevador né?', 'Quarta tenho 10h ou 14h.', true],
    ['Parcela? Qual o endereço?', 'Parcela em até 3x. Ficamos na Rua das Flores, 100.', false],
    ['Tem horário hoje?', 'Hoje não tenho mais. Amanhã às 9h serve?', false],
    ['Oi, tudo bem com vocês?', 'Tudo ótimo! Como posso ajudar?', false],
    ['Quanto é? faz desconto?', 'São R$ 180 e o valor é fixo.', false],
    ['tá, e o endereço', 'Rua das Flores, 100, sala 3.', false],
    ['Quem recusa né kkk marca aí', 'Marcado! Até quinta às 9h.', false],
  ],
};

/** `before`: the assistant's last line. The person accepts the time 9h of Thursday, offered there. */
export const ACCEPTED: TextSet = {
  dev: [
    ['Quinta às 9h está livre, quer que eu marque?', 'bora', true],
    ['Quinta às 9h está livre, quer que eu marque?', 'quinta tá ótimo', true],
    ['Quinta tenho 9h ou 14h.', 'o mais cedo', true],
    ['Quinta tenho 9h ou 14h.', 'de manhã pf', true],
    ['Quinta tenho 9h ou 14h.', 'nove', true],
    ['Quinta às 9h está livre, quer que eu marque?', '👍', true],
    ['Quinta tenho 9h ou 14h.', 'quinta pode ser', false],
    ['Quinta às 9h está livre, quer que eu marque?', 'vou ver com meu marido e te falo', false],
    ['Quinta às 9h está livre, quer que eu marque?', 'sim, mas teria mais tarde?', false],
    ['Quinta às 9h está livre, quer que eu marque?', 'quanto custa mesmo?', false],
    ['Quinta tenho 9h ou 14h.', 'sim', false],
    ['Quinta às 9h está livre, quer que eu marque?', 'me põe na lista se abrir sexta', false],
  ],
  check: [
    ['Tenho quinta às 9h. Serve?', 'serve demais', true],
    ['Tenho quinta às 9h. Serve?', 'beleza, na quinta então', true],
    ['Quinta tenho 9h ou 16h.', 'prefiro cedinho', true],
    ['Quinta tenho 9h ou 16h.', 'primeira opção', true],
    ['Tenho quinta às 9h. Serve?', 'vou sim', true],
    ['Quinta tenho 9h ou 16h.', 'manhã', true],
    ['Quinta tenho 9h ou 16h.', 'ok quinta', false],
    ['Tenho quinta às 9h. Serve?', 'acho que sim, confirmo amanhã', false],
    ['Tenho quinta às 9h. Serve?', 'só consigo depois das 10', false],
    ['Quinta tenho 9h ou 16h.', 'qualquer um dos dois tá bom? qual é melhor pra vocês', false],
    ['Tenho quinta às 9h. Serve?', 'hmm', false],
    ['Quinta tenho 9h ou 16h.', 'à tarde', false],
  ],
};
