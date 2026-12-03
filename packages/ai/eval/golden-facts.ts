import type { AgentProfile } from '../src/agent/prompt.ts';
import { formatCents } from './format.ts';

// H-72: the facts the judge checks a real reply against, from the tenant's profile. Only
// business data: no tone examples, no professional or team names.

const NO_PRICE = 'preço não informado ao paciente';

export function profileFacts(profile: AgentProfile): string {
  const services = profile.services.map(
    (service) =>
      `- ${service.name}: ${String(service.minutes)} min, ${profile.pricesForbidden ? NO_PRICE : formatCents(service.priceCents)}`,
  );
  const arrival = profile.arrival ? ' (' + profile.arrival + ')' : '';
  const knowledge = profile.knowledge.map((item) => `- ${item.question}: ${item.answer}`);
  return [
    `Área: ${profile.specialty ?? '—'}`,
    'Serviços:',
    ...services,
    `Horários: ${profile.hours.join('; ') || '—'}`,
    `Cancelamento: ${profile.cancellationRule ?? '—'}`,
    `Endereço: ${profile.address ?? '—'}${arrival}`,
    'Perguntas frequentes:',
    ...knowledge,
  ].join('\n');
}
