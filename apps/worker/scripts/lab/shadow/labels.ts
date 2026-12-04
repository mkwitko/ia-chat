import { readFileSync } from 'node:fs';
import * as z from 'zod';

// H-85 roadmap: Jev measured in shadow against INDEPENDENT labels (written by hand, never by the
// main model), not against agreement with the LLM. Two splits: `dev` may tune thresholds and
// questions; `holdout` is read only by the final measurement (run-shadow.ts). A test fails when
// any other source file names the holdout split.

export const Intent = {
  book: 'agendar',
  reschedule: 'remarcar',
  cancel: 'cancelar',
  price: 'preco',
  info: 'informacao',
  other: 'outro',
} as const;
export type Intent = (typeof Intent)[keyof typeof Intent];

export const Act = {
  question: 'pergunta',
  selection: 'selecao',
  confirmation: 'confirmacao',
  correction: 'correcao',
  withdrawal: 'desistencia',
} as const;
export type Act = (typeof Act)[keyof typeof Act];

export const Split = { dev: 'dev', holdout: 'holdout' } as const;
export type Split = (typeof Split)[keyof typeof Split];

export const labeledSchema = z.object({
  id: z.string(),
  mensagem: z.string(),
  ultima_da_recepcao: z.string(),
  intencao: z.enum(Intent),
  ato: z.enum(Act),
  pede_humano: z.boolean(),
  pede_orientacao_clinica: z.boolean(),
});
export type Labeled = z.infer<typeof labeledSchema>;

const LABELS_DIR = new URL('./labels/', import.meta.url);
const JSON_EXT = '.json';

export function readSplit(split: Split): Labeled[] {
  const raw: unknown = JSON.parse(readFileSync(new URL(`${split}${JSON_EXT}`, LABELS_DIR), 'utf8'));
  return z.array(labeledSchema).parse(raw);
}
