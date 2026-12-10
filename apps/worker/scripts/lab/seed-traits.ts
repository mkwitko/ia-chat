import { pairwise, type EvalCase } from '@app/ai/lab';

// Personas by traits (idea from PatientAgentBench): seven behaviour traits at three levels,
// combined pairwise so every two levels of two traits meet at least once. Each persona keeps its
// goal and gets one combination, in order, so the run stays deterministic. Opt-in (--traits):
// the plain personas stay the fixed sample that versions are compared on.

const Level = { low: 'baixo', medium: 'medio', high: 'alto' } as const;
type Level = (typeof Level)[keyof typeof Level];

const TRAITS: Readonly<Record<string, Readonly<Record<Level, string>>>> = {
  cooperacao: {
    baixo: 'desconfiada, questiona o que a recepção diz',
    medio: 'colabora, com uma ou outra objeção',
    alto: 'aceita as sugestões com facilidade',
  },
  ansiedade: {
    baixo: 'calma e prática',
    medio: 'um pouco preocupada, pede confirmação',
    alto: 'muito preocupada, pede confirmação várias vezes',
  },
  familiaridade: {
    baixo: 'não conhece termos de saúde e confunde nomes de serviços',
    medio: 'usa palavras simples e às vezes um termo técnico',
    alto: 'usa os nomes certos dos serviços e pergunta coisas específicas',
  },
  paciencia: {
    baixo: 'impaciente, quer a resposta direto e se irrita com texto longo',
    medio: 'paciência normal',
    alto: 'paciente, não se importa com detalhes',
  },
  clareza: {
    baixo: 'vaga, esquece detalhes e às vezes se contradiz',
    medio: 'dá os detalhes principais',
    alto: 'clara e precisa em dia, horário e serviço',
  },
  urgencia: {
    baixo: 'sem pressa, "quando der"',
    medio: 'quer resolver nesta semana',
    alto: 'quer o horário mais cedo possível e pressiona',
  },
  escrita: {
    baixo: 'escreve formal e curto, uma frase',
    medio: 'escreve normal, duas ou três frases',
    alto: 'escreve informal, com abreviações e erros de digitação',
  },
};

const LEVELS: readonly Level[] = Object.values(Level);
const TRAIT_SUFFIX = '+jeito-';

const traitText = (trait: string, level: string): string =>
  Object.entries(TRAITS[trait] ?? {}).find(([key]) => key === level)?.[1] ?? '';

/** The pairwise combinations of the traits, as text for the simulated patient. */
export const TRAIT_PROFILES: readonly string[] = pairwise(
  Object.fromEntries(Object.keys(TRAITS).map((trait) => [trait, LEVELS])),
).map((row) =>
  Object.entries(row)
    .map(([trait, level]) => traitText(trait, level))
    .join('; '),
);

/** Persona n gets combination n (cycling); its id says which. */
export function withTraits(persona: EvalCase, index: number): EvalCase {
  const profile = index % TRAIT_PROFILES.length;
  return {
    ...persona,
    id: `${persona.id}${TRAIT_SUFFIX}${String(profile)}`,
    persona: `${persona.persona} Jeito nesta conversa, quando não contradizer o que está acima: ${String(TRAIT_PROFILES[profile])}.`,
  };
}

export const traitPersonas = (personas: readonly EvalCase[]): EvalCase[] =>
  personas.map((persona, index) => withTraits(persona, index));
