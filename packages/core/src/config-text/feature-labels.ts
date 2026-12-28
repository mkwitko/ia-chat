import { Feature } from '../features.ts';

/** H-277: the features the chat turns on and off, named as in the panel. */
export const FEATURE_LABEL: Readonly<Record<Feature, string>> = {
  [Feature.audioTranscription]: 'Entender áudios',
  [Feature.ocrIdCard]: 'Ler documento e carteirinha',
  [Feature.ocrMedicalRequest]: 'Resumir pedido médico e exame',
  [Feature.waitlist]: 'Lista de espera',
  [Feature.packageBalance]: 'Saldo de pacotes',
  [Feature.recoveredReport]: 'Dinheiro recuperado',
  [Feature.noShowFollowUp]: 'Mensagem depois de uma falta',
  [Feature.leadFollowUp]: 'Retomar quem não marcou',
  [Feature.reviewRequest]: 'Pedir avaliação',
  [Feature.reactivation]: 'Reativar clientes',
  [Feature.crm]: 'Etiquetas e anotações nos clientes',
  [Feature.qualityReport]: 'Relatório de qualidade',
  [Feature.returnAlert]: 'Lembrar o cliente de voltar',
  [Feature.noShowRiskReminder]: 'Lembrete extra para quem costuma faltar',
  [Feature.reminderButtons]: 'Botões Confirmar e Remarcar no lembrete',
  [Feature.patientPreregistration]: 'Cadastro do paciente novo',
  [Feature.dailySummary]: 'Resumo do dia de manhã',
  [Feature.serviceDiscounts]: 'Descontos que o assistente pode oferecer',
  [Feature.satisfactionSurvey]: 'Perguntar como foi o atendimento',
};
