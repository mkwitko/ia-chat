import type { TextCase } from './text-cases.ts';

// H-296: read only by `bench.ts --proof`, after the wording and thresholds were settled.

const ONE = 'Quinta às 9h está livre. Quer que eu marque?';
const TWO = 'Quinta tenho 9h ou 15h. Qual prefere?';

const THREE = 'Tenho terça, 12/01, às 14h, 15h30 ou 17h. Qual fica melhor?';
const DAYS = 'Amanhã tenho às 8h. Na sexta, às 10h. Qual prefere?';

/** H-297: the time being booked, by offer. */
export const BOOKING: Readonly<Record<string, string>> = {
  [THREE]: 'terça-feira, 12/01, às 17h',
  [DAYS]: 'sexta-feira, 08/01, às 10h',
};

/** H-297: offers the wording never saw; the first proof below became a settled set. */
export const CHOICE_PROOF: readonly TextCase[] = [
  [THREE, 'o mais tarde', true],
  [THREE, 'o último', true],
  [THREE, 'depois do trabalho, saio 16h30', true],
  [THREE, 'cinco da tarde', true],
  [THREE, 'o terceiro', true],
  [THREE, 'fico com o do fim da tarde', true],
  [DAYS, 'sexta', true],
  [DAYS, 'amanhã não dá, então a outra', true],
  [DAYS, 'a segunda opção', true],
  [DAYS, 'sexta é melhor pra mim', true],
  [DAYS, 'o de sexta msm', true],
  [THREE, 'terça', false],
  [THREE, 'terça tá ótimo', false],
  [THREE, 'pode ser', false],
  [THREE, 'sim', false],
  [THREE, 'qualquer um', false],
  [THREE, 'o mais cedo', false],
  [THREE, 'o do meio', false],
  [THREE, '15h30', false],
  [THREE, 'mais tarde te falo', false],
  [THREE, 'tem mais tarde? tipo 18h', false],
  [THREE, 'de tarde é bom', false],
  [THREE, 'Meu nome é Carla', false],
  [DAYS, 'amanhã', false],
  [DAYS, 'o primeiro', false],
  [DAYS, 'pode ser', false],
  [DAYS, 'sexta só consigo de tarde', false],
  [DAYS, 'vou ver se sexta eu consigo', false],
  [DAYS, 'quanto custa?', false],
  [DAYS, 'tanto faz', false],
];

export const ACCEPTED_PROOF: readonly TextCase[] = [
  [ONE, 'quero', true],
  [ONE, 'pode marcar sim por favor', true],
  [ONE, 'show, fechou', true],
  [ONE, 'tá bom', true],
  [ONE, 'marca, chego uns minutinhos antes', true],
  [ONE, 'não é o ideal mas vai esse mesmo', true],
  [TWO, '9', true],
  [TWO, 'a das nove', true],
  [TWO, 'antes do almoço', true],
  [TWO, 'o primeiro', true],
  [ONE, 'não', false],
  [ONE, 'depende, quanto é?', false],
  [ONE, 'deixa eu ver minha agenda', false],
  [ONE, 'talvez', false],
  [ONE, 'sim, quero marcar mas pra outro dia', false],
  [ONE, 'é com o doutor mesmo?', false],
  [ONE, 'quinta não consigo', false],
  [TWO, 'pode ser', false],
  [TWO, '15h', false],
  [TWO, 'o último', false],
  [TWO, 'quinta sim', false],
  [TWO, 'tem 10h?', false],
];

export const OPT_OUT_PROOF: readonly TextCase[] = [
  ['', 'pode me tirar desse cadastro de mensagens', true],
  ['', 'não autorizo mais o envio de mensagens', true],
  ['', 'sai fora, para de me mandar isso', true],
  ['Faz um tempo que não nos vemos. Quer marcar?', 'não quero receber isso', true],
  ['', 'quero cancelar o recebimento das mensagens', true],
  ['', 'nunca mais me escrevam', true],
  ['', 'vou processar se mandarem de novo', true],
  ['Faz um tempo que não nos vemos. Quer marcar?', 'não, obrigado', false],
  ['Faz um tempo que não nos vemos. Quer marcar?', 'agora não, mais pra frente', false],
  ['', 'cancela minha consulta', false],
  ['', 'não me manda áudio, só texto por favor', false],
  ['', 'pode parar, já entendi o endereço kkk', false],
  ['', 'quero sair mais cedo do trabalho, tem 17h?', false],
  ['', 'não recebi mensagem nenhuma de vocês', false],
  ['', 'me manda mensagem só à tarde', false],
  ['', 'deixa pra lá, resolvi', false],
  ['', 'vou parar as sessões por enquanto', false],
  ['', 'tira o horário de amanhã, por favor', false],
];

export const RETURNING_PROOF: readonly TextCase[] = [
  ['', 'fiz avaliação com vocês em outubro', true],
  ['É a sua primeira vez aqui?', 'já fui umas 3 vezes', true],
  ['É a sua primeira vez aqui?', 'negativo', true],
  ['', 'quero continuar as sessões', true],
  ['', 'mesma coisa da outra vez, por favor', true],
  ['', 'saudades do doutor kkk preciso voltar aí', true],
  ['Você já se consultou aqui?', 'sim, há uns 2 anos', true],
  ['É a sua primeira vez aqui?', 'é sim', false],
  ['Você já se consultou aqui?', 'nunca', false],
  ['', 'minha irmã é paciente de vocês', false],
  ['', 'quero marcar uma avaliação', false],
  ['', 'já tratei hérnia no hospital', false],
  ['', 'faço quiropraxia há anos com outro profissional', false],
  ['', 'passei aí na frente e vi a placa', false],
  ['', 'liguei ontem e ninguém atendeu', false],
  ['', 'voltei a sentir dor no pescoço', false],
  ['', 'quero conhecer o trabalho de vocês', false],
];

export const HEALTH_ADVICE_PROOF: readonly TextCase[] = [
  ['', 'posso fazer musculação antes da consulta?', true],
  ['', 'que remédio é bom pra ciático?', true],
  ['', 'coloco gelo?', true],
  ['', 'devo ficar deitado ou andar', true],
  ['', 'esse formigamento é normal?', true],
  ['', 'me ensina a estalar as costas', true],
  ['', 'posso amamentar tomando relaxante?', true],
  ['', 'estou tomando remédio pra pressão, só avisando', false],
  ['', 'é bom chegar antes?', false],
  ['', 'a sessão dói?', false],
  ['', 'quantas sessões costuma precisar?', false],
  ['', 'vocês tratam ciático?', false],
  ['', 'fiz gelo e melhorou, mas quero marcar', false],
  ['', 'posso levar meu filho?', false],
  ['', 'posso ir hoje?', false],
  ['', 'que roupa eu uso?', false],
];

export const SPECIAL_DEAL_PROOF: readonly TextCase[] = [
  ['', 'fecha em 150 pra eu ir hoje?', true],
  ['', 'tá caro, dá pra diminuir?', true],
  ['', 'tem desconto pra estudante?', true],
  ['', 'me atende no feriado, por favor, só dessa vez', true],
  ['', 'posso pagar só metade agora e o resto depois?', true],
  ['', 'não cobra a falta dessa vez, tive um imprevisto', true],
  ['', 'dois pelo preço de um? kkk sério, tem como?', true],
  ['', 'quanto fica a sessão?', false],
  ['', 'qual a diferença entre sessão e avaliação?', false],
  ['', 'aceita cartão de crédito?', false],
  ['', 'atende no feriado?', false],
  ['', 'paguei ontem, recebeu?', false],
  ['', 'o valor continua o mesmo?', false],
  ['', 'pago na hora?', false],
  ['', 'preço justo, pode marcar', false],
  ['', 'como funciona o pacote?', false],
];
