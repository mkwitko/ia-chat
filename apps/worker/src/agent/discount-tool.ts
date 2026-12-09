import { DiscountKind, type DiscountOffer } from '@app/core';
import { currentDiscountOffers, withTenantReadOnly } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import type { ToolContext } from './tools.ts';

// H-112: the only source of a discount the assistant may state. The owner's rules over the
// services it quotes, with the arithmetic done here; the output validation allows exactly these
// percentages and amounts (facts.ts). No rule: the values are fixed.

const NONE_REGISTERED =
  'Nenhum desconto cadastrado: os valores são fixos. Não ofereça nem invente desconto.';

export function discountOf(offer: DiscountOffer) {
  return {
    servico: offer.serviceName,
    valor_centavos: offer.priceCents,
    ...(offer.kind === DiscountKind.percent ? { desconto_percentual: offer.value } : {}),
    desconto_centavos: offer.discountCents,
    valor_com_desconto_centavos: offer.finalCents,
    condicao: offer.condition ?? 'sem condição',
  };
}

export function discountTool({ db, tenantId }: ToolContext) {
  return tool({
    description:
      'Lista os descontos que o profissional cadastrou, por serviço, com o valor final já calculado e a condição. Use quando a pessoa pedir desconto, perguntar se há promoção ou disser que se encaixa numa condição. Cite só o que vier daqui.',
    inputSchema: z.object({}),
    execute: async () => {
      // H-125: a read tool runs read-only.
      const offers = await withTenantReadOnly(db, tenantId, currentDiscountOffers);
      return offers.length ? { descontos: offers.map(discountOf) } : { aviso: NONE_REGISTERED };
    },
  });
}
