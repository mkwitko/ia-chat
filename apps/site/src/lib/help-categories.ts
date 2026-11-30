/** Help center categories (spec 09), in display order. */
export const HELP_CATEGORIES = {
  comecar: 'Começar',
  'dia-a-dia': 'No dia a dia',
  assistente: 'Assistente',
  whatsapp: 'WhatsApp e Google',
  conta: 'Plano e cobrança',
  alertas: 'Avisos do painel',
} as const;
export type HelpCategory = keyof typeof HELP_CATEGORIES;
export const HELP_CATEGORY_IDS = Object.keys(HELP_CATEGORIES) as [HelpCategory, ...HelpCategory[]];

const SOON_SUFFIX = ' (em breve)';

/** Articles about unreleased features carry "(em breve)" in the title; the index shows a pill. */
export function splitSoon(title: string): { title: string; soon: boolean } {
  const soon = title.endsWith(SOON_SUFFIX);
  return { title: soon ? title.slice(0, -SOON_SUFFIX.length) : title, soon };
}
