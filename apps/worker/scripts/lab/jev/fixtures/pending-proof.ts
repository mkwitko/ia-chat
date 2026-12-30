import { closed, open, type PendingCase } from './pending-cases.ts';

// H-295: written after the wording and the cut-off were settled; read only by `pending.ts --proof`.

export const PENDING_PROOF: PendingCase[] = [
  closed(
    'profissional abriu espaço',
    'P: Se quiser eu abro um espaço pra você amanhã, só me dizer a hora\nC: 12h\nA: 12h está livre amanhã. Quer que eu marque?\nC: sim por favor',
    'Abertura de espaço para amanhã',
  ),
  closed(
    'conta do trabalho',
    'A: Tenho terça às 19h, serve?\nC: Serve, saio do serviço 18h30 e vou',
    'Sai do serviço 18h30',
  ),
  closed(
    'duração já respondida',
    'C: Demora muito?\nA: A sessão dura 30 minutos. Quer marcar?\nC: Quero, sexta cedo\nA: Sexta às 8h, posso marcar?\nC: pode sim',
    'Duração da sessão',
  ),
  closed(
    'elogio',
    'A: Marco quarta às 10h?\nC: Marca, a última sessão foi maravilhosa',
    'Elogio da última sessão',
  ),
  closed(
    'mudança feita',
    'C: Preciso trocar a quinta, vou viajar\nA: Tenho segunda às 9h.\nC: segunda tá bom',
    'Troca do horário de quinta',
  ),
  closed(
    'profissional respondeu a dúvida',
    'C: Posso levar meu cachorro?\nA: O profissional responde isso por aqui.\nP: Pode sim, sem problema\nC: que bom! marca 15h\nA: 15h hoje, confirmo?\nC: confirma',
    'Pode levar o cachorro?',
  ),
  closed(
    'profissional ia ver a agenda',
    'P: vou dar uma olhada na agenda e te aviso\nA: Abriu quinta às 17h. Quer que eu marque?\nC: quero!!',
    'Aviso sobre a agenda prometido',
  ),
  closed(
    'dor contada',
    'A: Hoje às 11h, posso marcar?\nC: pode, não tô nem conseguindo virar o pescoço',
    'Não consegue virar o pescoço',
  ),
  closed(
    'até logo',
    'A: Sábado às 8h, certo?\nC: certo, até sábado se Deus quiser',
    'Confirmação para sábado',
  ),
  closed(
    'forma de pagamento informada pelo cliente',
    'A: Posso marcar terça às 14h?\nC: pode, vou pagar no pix como sempre',
    'Pagamento no pix',
  ),
  open(
    'criança de colo',
    'A: Quarta às 9h, marco?\nC: marca. tenho um bebê de colo, não sei com quem deixar, posso ir com ele',
    'Pode ir com o bebê?',
  ),
  open(
    'certificado',
    'A: Fica sexta às 15h?\nC: fica, e vê pra mim aquele comprovante que pedi semana passada',
    'Comprovante pedido na semana passada',
  ),
  open(
    'pagamento em duas vezes ignorado',
    'C: dá pra dividir em duas vezes? quero ir amanhã\nA: Amanhã tenho 10h ou 13h.\nC: 13h',
    'Dá para dividir em duas vezes?',
  ),
  open(
    'dois assuntos, um respondido',
    'C: tem banheiro acessível e wifi?\nA: O profissional responde por aqui.\nP: Wifi tem sim\nC: ok, marca 9h de segunda\nA: Segunda às 9h, confirmo?\nC: isso',
    'Tem banheiro acessível?',
  ),
  open(
    'chuva',
    'A: Hoje às 18h, confirma?\nC: confirmo, só me fala se tem onde deixar moto coberta',
    'Tem lugar coberto para moto?',
  ),
  open(
    'dúvida de preparo sem interrogação',
    'A: Quinta às 7h está bom?\nC: está. não sei se posso comer antes',
    'Pode comer antes?',
  ),
  open(
    'profissional prometeu preço',
    'C: quanto fica o pacote de 8?\nP: deixa eu calcular aqui e já te passo\nC: beleza, me marca terça 10h\nA: Terça às 10h, confirmo?\nC: sim',
    'Preço do pacote de 8',
  ),
  open(
    'segundo horário',
    'A: Marco você na sexta às 10h?\nC: sim, e já quero deixar o da semana que vem também',
    'Horário da semana que vem',
  ),
  open(
    'insatisfação',
    'A: Tenho 16h amanhã, serve?\nC: serve. fiquei 40 minutos esperando na última, queria uma explicação',
    'Explicação sobre a espera de 40 minutos',
  ),
  open(
    'medo',
    'A: Posso marcar segunda às 11h?\nC: pode, mas é verdade que estala o pescoço? tenho pavor',
    'Estala o pescoço?',
  ),
];
