// Panel copy in pt-BR for Conta › Recursos (H-51): each feature in plain words, for the owner.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { FeatureKey } from './features-api';

export const FeaturesCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Recursos',
    hint: 'O que o assistente faz por você',
    intro: 'Ligue ou desligue o que o assistente faz. Desligar não apaga nada.',
    loadFailed: 'Não conseguimos carregar os recursos. Confira a conexão e tente de novo.',
    inPlan: (plan: string) => `Disponível no plano ${plan}`,
    planTag: (plan: string) => `Plano ${plan}`,
    yours: 'No seu plano',
    others: 'Em outros planos',
    seePlans: 'Ver planos',
    status: { on: 'Ligado.', off: 'Desligado.', change: 'Ligar ou desligar em Recursos' },
    configure: 'Configurar',
    configureServices: 'Escolher os dias em Serviços',
    open: 'Abrir relatório',
    items: {
      [FeatureKey.audioTranscription]: {
        label: 'Entender áudios',
        hint: 'O assistente ouve o áudio do cliente e responde por escrito.',
      },
      [FeatureKey.pixDeposit]: {
        label: 'Sinal por Pix',
        hint: 'Ao marcar, o assistente envia o Pix do sinal e segura o horário até você confirmar o recebimento.',
      },
      [FeatureKey.ocrPixReceipt]: {
        label: 'Ler comprovante de Pix',
        hint: 'Quando o cliente manda o comprovante, você vê o valor e confirma com um toque. O assistente nunca confirma sozinho.',
      },
      [FeatureKey.ocrIdCard]: {
        label: 'Ler documento e carteirinha',
        hint: 'Sugere nome, CPF e data de nascimento na ficha do cliente. Você aceita campo por campo.',
      },
      [FeatureKey.ocrMedicalRequest]: {
        label: 'Resumir pedido médico e exame',
        hint: 'Um resumo curto só para você, na ficha do cliente. O assistente não comenta o conteúdo.',
      },
      [FeatureKey.waitlist]: {
        label: 'Lista de espera',
        hint: 'Quem quer um horário mais cedo entra na lista. Se alguém desmarcar, o assistente oferece a vaga, uma pessoa por vez.',
      },
      [FeatureKey.packageBalance]: {
        label: 'Saldo de pacotes',
        hint: 'Você registra o pacote na ficha do cliente; cada “Compareceu” desconta uma sessão e o assistente informa o saldo quando perguntam.',
      },
      [FeatureKey.recoveredReport]: {
        label: 'Dinheiro recuperado',
        hint: 'Em Resultados e no resumo de segunda: quanto valem os atendimentos que o assistente marcou e que aconteceram.',
      },
      [FeatureKey.noShowFollowUp]: {
        label: 'Mensagem depois de uma falta',
        hint: 'Quando você marca “Faltou”, o assistente pergunta uma vez quando o cliente quer remarcar.',
      },
      [FeatureKey.leadFollowUp]: {
        label: 'Retomar quem não marcou',
        hint: 'Uma única mensagem, com o texto que você confirmou, para quem parou de responder sem marcar.',
      },
      [FeatureKey.reviewRequest]: {
        label: 'Pedir avaliação',
        hint: 'Depois do “Compareceu”, uma mensagem com o seu link de avaliação do Google.',
      },
      [FeatureKey.reactivation]: {
        label: 'Reativar clientes',
        hint: 'Uma lista de quem não volta há meses, para você revisar e enviar um convite. Nada sai sem você escolher.',
      },
      [FeatureKey.crm]: {
        label: 'Etiquetas e anotações nos clientes',
        hint: 'Etiquetas curtas e uma anotação particular em cada cliente, para você filtrar a lista. Nada disso vai para o assistente nem para os relatórios.',
      },
      [FeatureKey.qualityReport]: {
        label: 'Relatório de qualidade',
        hint: 'Toda segunda, em Resultados: quantas conversas foram para você, quantas ficaram sem resposta e que perguntas vale a pena ensinar ao assistente.',
      },
      [FeatureKey.returnAlert]: {
        label: 'Lembrar o cliente de voltar',
        hint: 'Passados os dias que você escolher em cada serviço, o cliente que não tem horário marcado recebe uma única mensagem convidando a voltar. Não vai a quem pediu para parar de receber mensagens.',
      },
      [FeatureKey.noShowRiskReminder]: {
        label: 'Lembrete extra para quem costuma faltar',
        hint: 'Primeira consulta, quem já faltou ou horário marcado com mais de 7 dias de antecedência recebe um lembrete a mais, 2 dias antes, pedindo para responder confirmando.',
      },
      [FeatureKey.reminderButtons]: {
        label: 'Botões Confirmar e Remarcar no lembrete',
        hint: 'No WhatsApp oficial, o cliente toca em um botão em vez de digitar. No WhatsApp por QR code, o lembrete continua pedindo para digitar CONFIRMAR ou REMARCAR.',
      },
      [FeatureKey.patientPreregistration]: {
        label: 'Cadastro do paciente novo',
        hint: 'Depois que um paciente novo marca, o assistente pergunta uma vez nome completo, data de nascimento e como conheceu o consultório. Ele pode pular.',
      },
      [FeatureKey.dailySummary]: {
        label: 'Resumo do dia de manhã',
        hint: 'Toda manhã, no horário que você escolher, um aviso no celular com os atendimentos de hoje, Pix para confirmar, conversas esperando você e atendimentos de ontem para marcar. O aviso mostra só números, nunca nomes nem mensagens. Nasce desligado.',
      },
      [FeatureKey.serviceDiscounts]: {
        label: 'Descontos que o assistente pode oferecer',
        hint: 'Você cadastra os descontos em Serviços e preços, com a condição de cada um (por exemplo, pagamento à vista). O assistente só fala de desconto que estiver cadastrado, com o valor já calculado. Pedido de outro desconto continua indo para você. Nasce desligado.',
      },
      [FeatureKey.satisfactionSurvey]: {
        label: 'Perguntar como foi o atendimento',
        hint: 'Depois do “Compareceu”, o cliente recebe uma pergunta com três opções: Ótimo, Bom ou Poderia melhorar. “Poderia melhorar” chega só para você, no Início e no celular. Só quem responde “Ótimo” recebe o link de avaliação, se “Pedir avaliação” estiver ligado. Sai só se o cliente falou com você nas últimas 24 horas. Nasce desligado.',
      },
      [FeatureKey.sessionPixCharge]: {
        label: 'Cobrar sessão ou pacote por Pix',
        hint: 'Na ficha do cliente você gera o Pix da sessão ou do pacote e envia na conversa; o assistente também envia quando o cliente pergunta como pagar. O dinheiro vai direto para a sua chave e só vale quando você marca “Recebi”.',
      },
    },
  },
  [Locale.enUS]: {},
});
