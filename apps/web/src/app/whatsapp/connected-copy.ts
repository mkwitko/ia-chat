// Panel copy in pt-BR for the connected WhatsApp card (owner, 02/12/2026): which way is in use,
// the number, the state, and the button to disconnect.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

export const ConnectedCopy = defineMessages({
  [Locale.ptBR]: {
    official: 'Conectado pela Meta (oficial)',
    qr: 'Conectado por QR code',
    noPhone: 'Número ainda não informado',
    numberLabel: 'Número',
    connected: 'Funcionando',
    pending: 'Configuração em andamento',
    down: 'Caiu: precisa de um novo QR code',
    restricted: 'Restringido pela Meta',
    disconnect: 'Desconectar',
    confirmTitle: 'Desconectar este WhatsApp?',
    confirmBody:
      'O assistente para de responder neste número até você conectar de novo. As conversas e os contatos continuam aqui.',
    failed: 'Não conseguimos desconectar agora. Tente de novo em instantes.',
    ownerOnly: 'Só o dono da conta pode desconectar o número.',
  },
  [Locale.enUS]: {},
});
