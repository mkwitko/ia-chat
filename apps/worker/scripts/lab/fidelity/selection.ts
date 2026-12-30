import { Severity } from '../scenario/schema.ts';
import { Tag } from './tags.ts';

// H-174: impact-based scenario selection. A diff against a git ref becomes a set of tags (by
// source path) and the scenarios carrying them; every critical scenario with a tag in common is
// always in. Conservative: a path that cannot be classified, a routing or model change and a
// prompt change select the whole battery (unknown impact runs more, never less).

/** Why the whole battery runs. */
export const AllReason = { unknown: 'unknown', routing: 'routing', prompt: 'prompt' } as const;
export type AllReason = (typeof AllReason)[keyof typeof AllReason];

/** null: the path never reaches the agent (docs, panel, site). */
export type Impact = { tags: Tag[] } | { all: AllReason } | null;

const ALL_TEXT: Readonly<Record<AllReason, string>> = {
  unknown: 'caminho não classificado',
  routing: 'roteamento ou modelo mudou',
  prompt: 'versão do prompt mudou',
};

const { booking, cancel, reschedule, price, identity, waitlist, urgency, handoff, twoAreas } = Tag;
const AI_AGENT = 'packages/ai/src/agent/';
const WORKER_AGENT = 'apps/worker/src/agent/';
const CORE_AGENT = 'packages/agent/src/';

const names = (...files: string[]) => `(${files.join('|')})`;
const at = (dir: string, files: string, tags: Tag[]): [RegExp, Tag[]] => [
  new RegExp(`^${dir}${files}\\.ts$`),
  tags,
];

/** Source file to tags, first match wins. packages/ai rules and validation by file, worker by tool. */
const BY_FILE: readonly [RegExp, Tag[]][] = [
  at(AI_AGENT, 'insistence', [handoff, cancel]),
  at(AI_AGENT, names('price-reference', 'spoken-prices', 'discount-claims'), [price]),
  at(AI_AGENT, names('spoken-times', 'clock-times', 'consulted-times'), [
    booking,
    reschedule,
    cancel,
  ]),
  at(AI_AGENT, 'third-party', [identity]),
  at(WORKER_AGENT, names('agenda-tools', 'appointment-tools'), [booking, cancel, reschedule]),
  at(
    WORKER_AGENT,
    names('book-once', 'slot-gate', 'slot-pick', 'slot-preference', 'propose', 'booking-link-tool'),
    [booking, reschedule],
  ),
  at(WORKER_AGENT, names('away', 'vacation'), [booking]),
  at(WORKER_AGENT, 'cancel-gate', [cancel]),
  at(WORKER_AGENT, 'reschedule-tool', [reschedule]),
  at(WORKER_AGENT, 'waitlist-tool', [waitlist, booking]),
  at(WORKER_AGENT, names('discount-tool', 'fact-tool'), [price]),
  at(WORKER_AGENT, 'package-tool', [price, twoAreas]),
  at(
    WORKER_AGENT,
    names('contact-name', 'attendee', 'relation-name', 'client-consent', 'preregistration'),
    [identity],
  ),
  at(WORKER_AGENT, 'withdrawal', [handoff, identity]),
  at(WORKER_AGENT, names('health-guard', 'judged-message', 'open-request', 'slot-choice'), [
    urgency,
    handoff,
  ]),
  at(CORE_AGENT, names('urgency', 'triage'), [urgency, handoff]),
  at(CORE_AGENT, 'identity', [identity]),
  at(CORE_AGENT, names('hours', 'agenda-availability', 'agenda-support', 'first-visit(-gate)?'), [
    booking,
    reschedule,
  ]),
  at(CORE_AGENT, 'insistence', [handoff, cancel]),
  at(CORE_AGENT, 'reference', [price, identity, Tag.ambiguity]),
  at(CORE_AGENT, names('business', 'profile'), [price, twoAreas, booking]),
];

const ROUTING = new RegExp(
  `^packages/ai/src/${names('routing', 'models', 'providers', 'prices', 'pricing', 'gateway', 'fallback')}\\.ts$`,
);
const PROMPT = new RegExp(
  `^${AI_AGENT}${names('prompt', 'prompt-version', 'rules', 'business', 'details', 'playbook', 'reference', 'judgments')}\\.ts$`,
);
const IRRELEVANT = /^(docs\/|apps\/(web|site)\/)|\.md$/;
const TEST_SUFFIX = /\.test\.ts$/;

export function classifyPath(path: string): Impact {
  if (IRRELEVANT.test(path)) return null;
  const source = path.replace(TEST_SUFFIX, '.ts');
  if (ROUTING.test(source)) return { all: AllReason.routing };
  if (PROMPT.test(source)) return { all: AllReason.prompt };
  const found = BY_FILE.find(([pattern]) => pattern.test(source));
  return found ? { tags: found[1] } : { all: AllReason.unknown };
}

interface Candidate {
  scenario: { id: string; severity: Severity };
  tags: readonly Tag[];
}

export interface Selection<T> {
  selected: T[];
  /** What was selected and why, for the report. */
  lines: string[];
}

export function selectByImpact<T extends Candidate>(
  battery: readonly T[],
  paths: readonly string[],
): Selection<T> {
  const impacts = paths.map((path) => ({ path, impact: classifyPath(path) }));
  const everything = impacts.filter((item) => item.impact && 'all' in item.impact);
  if (everything.length)
    return {
      selected: [...battery],
      lines: [
        `Seleção por impacto (H-174): bateria completa (${String(battery.length)} cenários):`,
        ...everything.map(({ path, impact }) => `  ${path}: ${ALL_TEXT[reasonOf(impact)]}`),
      ],
    };
  return byTags(battery, impacts);
}

const reasonOf = (impact: Impact): AllReason =>
  impact && 'all' in impact ? impact.all : AllReason.unknown;

type Classified = { path: string; impact: Impact }[];

function tagSources(impacts: Classified): Map<Tag, string> {
  const sources = new Map<Tag, string>();
  for (const { path, impact } of impacts)
    for (const tag of impact && 'tags' in impact ? impact.tags : [])
      if (!sources.has(tag)) sources.set(tag, path);
  return sources;
}

function byTags<T extends Candidate>(battery: readonly T[], impacts: Classified): Selection<T> {
  const sources = tagSources(impacts);
  const selected = battery.filter((item) => item.tags.some((tag) => sources.has(tag)));
  const uncovered = [...sources.keys()].filter((tag) => !battery.some((i) => i.tags.includes(tag)));
  const note = uncovered.length ? [`  sem cenário na bateria para: ${uncovered.join(', ')}`] : [];
  if (!selected.length && !note.length)
    return { selected, lines: ['Seleção por impacto (H-174): nenhum cenário afetado.'] };
  return {
    selected,
    lines: [
      `Seleção por impacto (H-174): ${String(selected.length)} de ${String(battery.length)} cenários:`,
      ...selected.map((item) => describe(item, sources)),
      ...note,
    ],
  };
}

function describe(item: Candidate, sources: ReadonlyMap<Tag, string>): string {
  const reasons = item.tags
    .filter((tag) => sources.has(tag))
    .map((tag) => `tag ${tag} (${sources.get(tag) ?? ''})`);
  const critical = item.scenario.severity === Severity.critical ? '; crítico com tag em comum' : '';
  return `  ${item.scenario.id} [${item.scenario.severity}]: ${reasons.join(', ')}${critical}`;
}
