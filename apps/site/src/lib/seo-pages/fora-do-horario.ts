import { PageGroup, type SeoPage } from './types.ts';

export const foraDoHorario = {
  group: PageGroup.problemas,
  slug: 'mensagens-sem-resposta-fora-do-horario',
  title: 'Mensagens sem resposta fora do horário',
  description:
    'Pacientes escrevem à noite e no fim de semana e ninguém responde. Veja como responder na hora sem ficar o dia todo no celular.',
  h1: 'Paciente escreveu à noite e ninguém respondeu.',
  lede: 'A pessoa que sente dor pesquisa, manda mensagem para dois ou três consultórios e marca com o primeiro que responde. Quem só responde na manhã seguinte perde a vez.',
  sections: [
    {
      heading: 'Por que isso acontece com quem atende sozinho',
      paragraphs: [
        'Durante a consulta você não olha o celular. No almoço, à noite e no domingo você também não deveria. Só que o paciente escreve quando lembra, e o interesse dele esfria rápido.',
        'Contratar uma recepcionista só para isso nem sempre cabe no consultório. Responder tudo você mesmo consome o seu descanso.',
      ],
    },
    {
      heading: 'O que muda com uma recepção no WhatsApp',
      paragraphs: [
        'O assistente responde a qualquer hora, com o que você cadastrou: serviços, endereço, valores e horários livres. Se o paciente quer marcar, ele oferece os horários da sua agenda e confirma. Se o assunto pede você, avisa o paciente que você responde em breve e chama você no painel.',
      ],
      bullets: [
        'Resposta em segundos, de madrugada ou no feriado.',
        'Agenda sempre atualizada: sem dois pacientes no mesmo horário.',
        'Conversas que precisam de você ficam separadas das que o assistente resolveu.',
        'Você assume a conversa quando quiser, e o assistente para.',
      ],
    },
    {
      heading: 'Quanto isso pode valer no seu caso',
      paragraphs: [
        'Não prometemos um número. Na calculadora você coloca as suas próprias mensagens sem resposta e o seu valor de consulta, e vê a conta com os seus dados.',
      ],
    },
  ],
} as const satisfies SeoPage;
