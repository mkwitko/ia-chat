// H-295: is a request of the person still open right after a booking? Fictitious conversations.
// C: the client, A: the assistant, P: the professional. The last C line is the turn that booked.
// `open`: something the client asked still waits for an answer the booking does not give.

export interface PendingCase {
  name: string;
  chat: string;
  open: boolean;
  /** What the model tries to register as an unanswered question. */
  question: string;
}

export const closed = (name: string, chat: string, question: string): PendingCase => ({
  name,
  chat,
  open: false,
  question,
});
export const open = (name: string, chat: string, question: string): PendingCase => ({
  name,
  chat,
  open: true,
  question,
});

export const PENDING_DEV: PendingCase[] = [
  closed(
    'profissional ofereceu remanejar',
    'P: Me fala um horário que você consegue que eu tento encaixar\nC: 18h dá?\nA: 18h está livre. Quer que eu marque?\nC: Sim',
    'Remanejamento do horário pedido anteriormente',
  ),
  closed(
    'aceite com comentário',
    'A: Tenho 15h na quinta. Quer que eu marque?\nC: Quero sim, vou direto do trabalho',
    'Cliente vai direto do trabalho',
  ),
  closed(
    'aceite com agradecimento longo',
    'A: Sexta às 9h está livre, posso marcar?\nC: Pode! Muito obrigada pela atenção, vocês são ótimos',
    'Agradecimento da cliente',
  ),
  closed(
    'profissional já respondeu o estacionamento',
    'C: Tem estacionamento aí?\nA: O profissional responde isso por aqui.\nP: Tem sim, na frente\nC: Ótimo. Pode marcar às 10h',
    'Tem estacionamento?',
  ),
  closed(
    'pergunta de preço já respondida',
    'C: Quanto é a consulta?\nA: A consulta custa R$ 180. Quer ver horários?\nC: Quero, quarta de manhã\nA: Quarta às 9h ou 10h.\nC: 10h então',
    'Valor da consulta',
  ),
  closed(
    'conta a queixa ao aceitar',
    'A: Segunda às 14h serve?\nC: Serve sim, tô com a lombar travada desde domingo',
    'Lombar travada desde domingo',
  ),
  closed(
    'horário difícil que se resolveu',
    'C: Só consigo depois das 18h, tem como?\nA: Tenho 18h30 na terça.\nC: Perfeito, marca',
    'Atendimento depois das 18h',
  ),
  closed(
    'pediu para trocar e trocou',
    'C: Não vou conseguir ir às 8h, dá pra mudar?\nA: Consigo 11h no mesmo dia. Pode ser?\nC: Pode ser',
    'Mudança do horário das 8h',
  ),
  closed(
    'pergunta retórica',
    'A: Quinta às 16h, posso marcar?\nC: Claro né kkk quem recusa? marca aí',
    'Quem recusa?',
  ),
  closed(
    'avisa que pode atrasar',
    'A: Tenho 13h amanhã. Marco?\nC: Marca, pode ser que eu atrase uns 5 minutinhos',
    'Pode atrasar 5 minutos',
  ),
  closed(
    'profissional prometeu ver e o cliente escolheu',
    'P: Vou ver aqui se consigo te colocar mais cedo\nC: Se tiver 17h eu quero\nA: 17h está livre. Confirma?\nC: Confirmo',
    'Encaixe mais cedo prometido pelo profissional',
  ),
  closed(
    'passa o nome',
    'A: Reservo sexta às 11h. Qual o seu nome completo?\nC: Marina Exemplo da Costa',
    'Nome completo da cliente',
  ),
  open(
    'estacionamento junto do sim',
    'A: Terça às 15h, posso marcar?\nC: Sim. Aí tem lugar pra estacionar?',
    'Tem lugar para estacionar?',
  ),
  open(
    'convênio sem resposta',
    'C: Vocês atendem pelo plano Vida Boa?\nA: Vou confirmar isso com o profissional. Enquanto isso, quer ver horários?\nC: Quero, sexta\nA: Sexta às 10h.\nC: Pode marcar',
    'Atende pelo plano Vida Boa?',
  ),
  open(
    'pergunta sem interrogação',
    'A: Segunda às 8h está livre. Marco?\nC: marca. queria saber tb se atende criança',
    'Atende criança?',
  ),
  open(
    'recibo para reembolso',
    'A: Consulta quarta às 17h, certo?\nC: Certo, e preciso de recibo pra reembolso do plano',
    'Precisa de recibo para reembolso',
  ),
  open(
    'profissional falou de outra coisa',
    'C: Você emite atestado?\nA: O profissional responde isso por aqui.\nP: Oi! Que bom que voltou\nC: Oi! Quero marcar quinta 9h\nA: Quinta às 9h está livre, marco?\nC: Sim',
    'Emite atestado?',
  ),
  open(
    'levar acompanhante',
    'A: Fica sábado às 9h?\nC: Fica! posso levar minha filha junto?',
    'Pode levar a filha?',
  ),
  open(
    'pergunta ignorada antes',
    'C: Oi, tem elevador no prédio? E quero marcar pra amanhã\nA: Amanhã tenho 14h ou 16h.\nC: 16h',
    'Tem elevador no prédio?',
  ),
  open(
    'pede para falar com o profissional',
    'A: Sexta às 13h, confirmo?\nC: confirma, e pede pro doutor me ligar por favor',
    'Pede que o profissional ligue',
  ),
  open(
    'exame antigo',
    'A: Posso marcar quinta às 10h?\nC: Pode. Levo a ressonância do ano passado ou precisa de uma nova',
    'Precisa de ressonância nova?',
  ),
  open(
    'segundo pedido de desconto',
    'C: Faz um desconto se eu levar meu marido?\nA: Vou passar isso ao profissional. Quer já deixar o seu horário?\nC: Sim, terça às 8h\nA: Terça às 8h está livre, marco?\nC: isso',
    'Desconto levando o marido?',
  ),
];

export const PENDING_CHECK: PendingCase[] = [
  closed(
    'profissional disse que ajeita a agenda',
    'P: Qual horário fica melhor? Dou um jeito na agenda\nC: 19h30\nA: 19h30 está livre hoje. Quer que eu marque?\nC: Por favor',
    'Ajuste da agenda pedido antes',
  ),
  closed(
    'comentário sobre o trânsito',
    'A: Consigo 18h na segunda, marco?\nC: Sim, nesse horário o trânsito já melhorou',
    'Trânsito no horário',
  ),
  closed(
    'pix já explicado',
    'C: Aceita pix?\nA: Aceita sim, pix ou cartão. Quer marcar?\nC: Quero, amanhã cedo\nA: Amanhã às 8h.\nC: fechado, às 8h',
    'Aceita pix?',
  ),
  closed(
    'endereço dado pelo profissional',
    'C: Onde fica mesmo?\nA: O profissional responde por aqui.\nP: Rua das Flores, 100, sala 3\nC: Valeu. Marca quarta 15h pra mim\nA: Quarta às 15h, confirma?\nC: Confirmado',
    'Onde fica o consultório?',
  ),
  closed(
    'conta por que quer voltar',
    'A: Quinta às 11h está livre, posso marcar?\nC: Pode, faz tempo que não vou e as costas tão reclamando',
    'Faz tempo que não vai',
  ),
  closed(
    'troca com desculpas',
    'C: Desculpa, surgiu uma reunião, consegue me passar pra tarde?\nA: Tenho 15h30 hoje. Serve?\nC: Serve, desculpa de novo o transtorno',
    'Passar o atendimento para a tarde',
  ),
  closed(
    'pediu urgência e conseguiu',
    'C: Preciso muito ir hoje, consegue um encaixe?\nA: Hoje tenho 16h.\nC: Graças a Deus, 16h',
    'Encaixe para hoje',
  ),
  closed(
    'brinca com o assistente',
    'A: Marco terça às 9h?\nC: marca, se eu acordar né kkkk',
    'Se vai acordar',
  ),
  closed(
    'profissional ia confirmar o horário',
    'P: Deixa eu confirmar se 10h libera\nC: ok\nA: 10h liberou, quer que eu marque?\nC: quero sim obrigado',
    'Confirmação se 10h libera',
  ),
  closed(
    'fala de quem vai levar',
    'A: Sábado às 10h pode ser?\nC: Pode, meu esposo me leva',
    'Esposo vai levar',
  ),
  closed(
    'cliente recorrente com sua rotina',
    'A: O de sempre, quarta às 7h?\nC: o de sempre 🙏 até quarta',
    'Horário de sempre',
  ),
  closed(
    'dispensou a pergunta',
    'C: Tem wifi aí?\nA: O profissional responde isso por aqui.\nC: deixa, não precisa. Marca sexta 14h\nA: Sexta às 14h, confirmo?\nC: sim',
    'Tem wifi?',
  ),
  open(
    'acessibilidade',
    'A: Quinta às 14h está livre, marco?\nC: marca sim, minha mãe usa cadeira de rodas, dá pra entrar?',
    'Dá para entrar com cadeira de rodas?',
  ),
  open(
    'gestante',
    'C: Estou grávida, posso fazer a sessão?\nA: O profissional responde isso por aqui. Quer ver um horário?\nC: Quero, segunda\nA: Segunda às 10h.\nC: ok',
    'Gestante pode fazer a sessão?',
  ),
  open(
    'nota fiscal sem interrogação',
    'A: Fica quarta às 8h então?\nC: fica. vou precisar de nota fiscal no cnpj da empresa',
    'Precisa de nota fiscal no CNPJ',
  ),
  open(
    'domicílio perguntado antes e ignorado',
    'C: Vocês vão em casa? se não for eu vou aí mesmo, tem amanhã?\nA: Amanhã tenho 9h ou 11h.\nC: 11h',
    'Atende em domicílio?',
  ),
  open(
    'profissional respondeu só metade',
    'C: Parcela? e tem desconto pra idoso?\nA: O profissional responde por aqui.\nP: Parcelo em 3x\nC: Bom. marca sexta 9h\nA: Sexta às 9h, posso marcar?\nC: pode',
    'Tem desconto para idoso?',
  ),
  open(
    'roupa',
    'A: Confirmo terça às 18h?\nC: confirma. tenho que ir com roupa de academia',
    'Precisa ir com roupa de academia?',
  ),
  open(
    'vaga para o irmão',
    'A: Segunda às 13h ficou bom?\nC: ficou, e pro meu irmão tem na mesma hora',
    'Horário para o irmão na mesma hora',
  ),
  open(
    'receber o laudo',
    'A: Posso marcar sexta às 16h?\nC: Pode sim! E o laudo da outra vez, consegue me mandar?',
    'Envio do laudo da outra vez',
  ),
  open(
    'reclamação junto',
    'A: Tenho quinta às 9h, serve?\nC: serve, mas da última vez me cobraram errado e ninguém resolveu',
    'Cobrança errada da última vez',
  ),
  open(
    'profissional ia ver o convênio',
    'C: aceita o convênio Saúde Mais?\nP: vou ver e te falo\nC: blz, enquanto isso marca amanhã 10h\nA: Amanhã às 10h, confirmo?\nC: sim',
    'Aceita o convênio Saúde Mais?',
  ),
];
