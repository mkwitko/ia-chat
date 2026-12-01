// Estimate of what the client pays Meta directly (spec 07, "Custo por perfil de consumo").
// Volumes are hypotheses from the cost spreadsheet; the rate is Meta's BRL rate card for Brazil in
// force since 01/10/2026 (utility = service = R$ 0,035 per delivered message; 1.000 free service
// messages per number per month), checked on 30/11/2026 at
// https://developers.facebook.com/docs/whatsapp/pricing (H-65). Revise when Meta changes its table
// or the pilot gives real volumes.

/** When the rate below was last checked against Meta's published table. */
export const META_ESTIMATE_DATE = '30/11/2026';
/** Since when Meta's Brazil rate card is in force. */
export const META_RATE_SINCE = '01/10/2026';
/** Utility (reminders) and service (replies) per delivered message: 3,5 centavos, not whole cents. */
export const META_RATE_LABEL = 'R$ 0,035';

export interface MetaProfile {
  name: string;
  conversations: number;
  appointments: number;
  /** Cents per month, paid to Meta on the client's own card. */
  metaCents: number;
}

export const META_PROFILES: readonly MetaProfile[] = [
  { name: 'Baixo', conversations: 150, appointments: 30, metaCents: 210 },
  { name: 'Médio', conversations: 400, appointments: 80, metaCents: 5_460 },
  { name: 'Alto', conversations: 1_200, appointments: 200, metaCents: 23_100 },
];
