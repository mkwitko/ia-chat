import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { SourceKind } from './simulator-api';

// Spec 10, "Simulador": pt-BR copy, written for the professional.

export const SimulatorCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Testar o assistente',
    intro: 'Converse com o assistente como se fosse um paciente e veja como ele responde.',
    notice:
      'Nada aqui é enviado a pacientes nem aparece nas suas conversas. Não escreva dados de pacientes reais.',
    limits:
      'Agendar, remarcar e cancelar rodam como ensaio: você vê o que o assistente faria, e nada é gravado na sua agenda. O paciente de teste tem um agendamento de mentira, para você testar remarcar e cancelar.',
    scenariosTitle: 'Cenários prontos',
    scenariosHint:
      'Escolha uma situação comum e veja a conversa inteira. Cada mensagem conta no limite de testes.',
    turns: (count: number) =>
      count === 1 ? '1 mensagem do paciente' : `${String(count)} mensagens do paciente`,
    checkLabel: (title: string) => `${title}: o que conferir.`,
    wouldDo: 'Faria:',
    empty:
      'Ou escreva como um paciente escreveria. Por exemplo: “Oi, quanto custa a primeira consulta?”',
    fieldLabel: 'Mensagem do paciente',
    placeholder: 'Escreva a mensagem do paciente',
    send: 'Enviar',
    sending: 'Pensando…',
    reset: 'Recomeçar conversa',
    patient: 'Paciente (teste)',
    assistant: 'Assistente',
    usedTitle: 'O que o assistente usou',
    usedNothing: 'Não usou nenhuma informação cadastrada.',
    fixed: 'Resposta pronta do sistema, sem IA.',
    handoff: 'Aqui o assistente passaria a conversa para você.',
    compare: 'Comparar formal e informal',
    compareHint: 'Mostra a mesma pergunta respondida dos dois jeitos, lado a lado. Nada é salvo.',
    compareTitle: 'A mesma pergunta, dos dois jeitos',
    formal: 'Educado e formal',
    informal: 'Leve e próximo',
    chatLabel: 'Conversa de teste',
    failed: 'Não conseguimos simular agora. Tente de novo.',
    tooMany: 'Você chegou ao limite de mensagens de teste por hora. Tente mais tarde.',
    locked: 'O simulador abre depois da 1ª parcela da implantação.',
    lockedTitle: 'O simulador abre depois da 1ª parcela da implantação',
    lockedBody:
      'Cada resposta do assistente tem um custo para nós, por isso o teste só abre quando a implantação começa. Enquanto isso, veja abaixo, em conversas de exemplo, como ele responde.',
    lockedAction: 'Ver a implantação',
    examplesTitle: 'Conversas de exemplo',
    examplesNote: 'Dados fictícios, só para mostrar o jeito do assistente.',
    off: 'O simulador não está disponível neste ambiente.',
    sourceKind: {
      [SourceKind.service]: 'Serviço e preço',
      [SourceKind.package]: 'Pacote',
      [SourceKind.address]: 'Endereço',
      [SourceKind.arrival]: 'Como chegar',
      [SourceKind.knowledge]: 'Base de conhecimento',
      [SourceKind.tool]: 'Ação',
    },
  },
  [Locale.enUS]: {},
});
