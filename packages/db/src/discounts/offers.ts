import { discountOffers, type DiscountOffer } from '@app/core';
import type { Tx } from '../index.ts';

// H-112: what the assistant may offer now = the owner's active rules over the services the
// assistant already quotes (active and visible to the patient).

export async function currentDiscountOffers(tx: Tx): Promise<DiscountOffer[]> {
  const [rules, services] = await Promise.all([
    tx.serviceDiscount.findMany({ where: { active: true }, orderBy: { createdAt: 'asc' } }),
    tx.service.findMany({
      where: { active: true, visibleToPatient: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, priceCents: true },
    }),
  ]);
  return discountOffers(rules, services);
}
