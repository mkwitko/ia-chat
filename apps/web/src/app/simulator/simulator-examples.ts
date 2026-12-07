import { SimRole, type SimulatedMessage } from './simulator-api';

// Fictional conversations (H-114): shown while the simulator is locked. No real patient data.

export interface ExampleChat {
  title: string;
  lines: SimulatedMessage[];
}

export const EXAMPLE_CHATS: ExampleChat[] = [
  {
    title: 'Preço e endereço',
    lines: [
      { role: SimRole.patient, text: 'Oi, quanto custa a primeira consulta e onde fica?' },
      {
        role: SimRole.assistant,
        text: 'Olá! A avaliação inicial custa R$ 180,00 e dura 60 minutos. Fica na Rua das Flores, 100, Centro. Quer que eu veja os horários livres?',
      },
    ],
  },
  {
    title: 'Pedido de horário',
    lines: [
      { role: SimRole.patient, text: 'Tem horário na sexta à tarde?' },
      {
        role: SimRole.assistant,
        text: 'Sexta tenho 14h e 16h livres. Qual prefere? Assim que você escolher, deixo reservado.',
      },
    ],
  },
  {
    title: 'Pergunta que o assistente não responde',
    lines: [
      { role: SimRole.patient, text: 'Posso tomar remédio para dor antes da consulta?' },
      {
        role: SimRole.assistant,
        text: 'Essa é uma pergunta para o profissional. Vou avisar agora e ele responde por aqui assim que puder.',
      },
    ],
  },
];
