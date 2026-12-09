import { describe, expect, it } from 'vitest';
import { catalogCents, knownNames, offeredTimes } from './evidence-builder.ts';

describe('offeredTimes (times the assistant already offered pass the time check)', () => {
  it('takes times from earlier assistant replies only, never from the patient', () => {
    const history = [
      { role: 'user' as const, content: 'pode ser dia 8 às 14h?' },
      { role: 'assistant' as const, content: 'Tenho terça, 08/12, às 8h ou 12h.' },
    ];
    expect(offeredTimes({ history })).toEqual(['08:00', '12:00']);
  });
});

describe('catalogCents (amounts the price check accepts)', () => {
  it('accepts an amount the owner wrote in the knowledge base, like a package price', () => {
    const profile = {
      services: [{ id: 'ajuste', name: 'Sessão', minutes: 30, priceCents: 25_000 }],
      business: {
        paymentMethods: [],
        packages: [{ name: '4 sessões', priceCents: 80_000 }],
        team: [],
        otherPlaces: [],
      },
      knowledge: [{ question: 'Pacote pelo site?', answer: 'Quem vem pelo site paga R$ 790,00.' }],
    };
    expect(catalogCents(profile)).toEqual([25_000, 80_000, 79_000]);
  });
});

describe('knownNames (H-121: names that are no third party)', () => {
  it('takes the person, the professional, the team, the services and the agenda', () => {
    const names = knownNames({
      profile: {
        professionalName: 'Dra. Ana Exemplo',
        services: [{ id: 'q', name: 'Quiropraxia', minutes: 30, priceCents: 18_000 }],
        business: { paymentMethods: [], packages: [], team: ['Bruno Exemplo'], otherPlaces: [] },
      },
      state: { contactName: 'Maria', appointments: ['quinta 9h com Carlos'], done: [] },
    });
    expect(names).toEqual([
      'Maria',
      'Dra. Ana Exemplo',
      'Bruno Exemplo',
      'Quiropraxia',
      'quinta 9h com Carlos',
    ]);
  });
});
