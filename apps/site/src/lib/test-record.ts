// What we measured and what we fixed, for /como-testamos. Update here, never in the page.
// Only measured results go in "MEASURED_RUNS"; no target and no projection (site honesty rules).
// Sources: docs/spec/README.md (H-184, H-188..H-193), docs/plan/AI-EXCELLENCE-ROADMAP.md and the
// merged pull requests (changelog 10/12: #314, #315, #316; 11/12: #317, #318).

const PERCENT = 100;
const LIVE_RUN_DATE = '10/12/2026';

export interface MeasuredRun {
  /** Display date, dd/mm/yyyy. */
  date: string;
  what: string;
  passed: number;
  total: number;
  /** Where the number comes from, for whoever updates this file. */
  source: string;
}

export const CRITICAL_SITUATIONS = 47;
export const REPEATS_PER_SITUATION = 3;

export const MEASURED_RUNS: readonly MeasuredRun[] = [
  {
    date: LIVE_RUN_DATE,
    what: 'conversas completas, com o modelo que usamos de verdade',
    passed: 116,
    total: 141,
    source: 'docs/plan/AI-EXCELLENCE-ROADMAP.md, Medições ao vivo publicadas (10/12/2026, 7212ff6)',
  },
  {
    date: LIVE_RUN_DATE,
    what: 'conversas de lista de espera, depois da correção',
    passed: 18,
    total: 18,
    source: 'docs/plan/AI-EXCELLENCE-ROADMAP.md, Medições ao vivo publicadas (10/12/2026, 3556abc)',
  },
];

export const percentOf = (run: Pick<MeasuredRun, 'passed' | 'total'>): number =>
  Math.round((run.passed / run.total) * PERCENT);

export interface FixDay {
  date: string;
  fixes: readonly string[];
}

/** Newest first. */
export const CHANGELOG: readonly FixDay[] = [
  {
    date: '11/12/2026',
    fixes: [
      'Entende “marca pra minha mãe” mesmo em mensagens separadas e sem acento.',
      'Entende “10 e meia”, “onze”, “3 e meia da tarde” e “15:30h”.',
      'Não confunde “sessão de 1h” com horário.',
      'Lê preço escrito por extenso, como “duzentos reais”.',
      'Bloqueia orientação como “coloque gelo” ou “tome um analgésico”.',
      'Não trata “Unimed” como se fosse o nome de uma pessoa.',
    ],
  },
  {
    date: LIVE_RUN_DATE,
    fixes: [
      'Lista de espera sem pedir datas: sem datas, vale por 30 dias.',
      'O preço “para quem vem pelo site” só aparece para quem disse que veio pelo site.',
      'O link de avaliação vai para todos que respondem a pesquisa, não só para os satisfeitos (regra do Google).',
    ],
  },
];
