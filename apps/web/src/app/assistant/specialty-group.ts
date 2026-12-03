// H-74: the ready roteiros and the question library come in six groups. Keys mirror core
// `TemplateId` (the web does not import @app/core); any other area uses the general set.

export const SpecialtyGroup = {
  chiropractic: 'chiropractic',
  physiotherapy: 'physiotherapy',
  psychology: 'psychology',
  nutrition: 'nutrition',
  dentistry: 'dentistry',
  general: 'general',
} as const;
export type SpecialtyGroup = (typeof SpecialtyGroup)[keyof typeof SpecialtyGroup];

const GROUP_OF: Readonly<Record<string, SpecialtyGroup>> = {
  quiropraxia: SpecialtyGroup.chiropractic,
  fisioterapia: SpecialtyGroup.physiotherapy,
  pilates: SpecialtyGroup.physiotherapy,
  psicologia: SpecialtyGroup.psychology,
  nutricao: SpecialtyGroup.nutrition,
  odontologia: SpecialtyGroup.dentistry,
};

export function specialtyGroup(specialty: string | null | undefined): SpecialtyGroup {
  return (specialty ? GROUP_OF[specialty] : undefined) ?? SpecialtyGroup.general;
}
