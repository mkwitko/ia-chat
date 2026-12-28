import { ServiceFormat, parseBusinessProfile } from '../profile/business-profile.ts';
import { SetupIssueCode, Severity, type SetupIssue } from '../setup-check/setup-check.ts';
import { ConfigScreen, SCREEN_LINK, type ScreenLink } from './screens.ts';
import type { ConfigState } from './state.ts';

// H-276: what is missing, as the settings chat says it. The list comes from the setup check
// (H-128) plus the address, never from the model; one gap is asked at a time, first
// what a message settles.

export interface ConfigGap {
  text: string;
  /** The question that settles it right in the chat; absent when only the screen can. */
  ask?: string;
  blocker: boolean;
  link: ScreenLink;
}

const ASK: Readonly<Partial<Record<SetupIssueCode, string>>> = {
  [SetupIssueCode.hoursMissing]:
    'Em que dias e horários você atende? Pode ser do seu jeito, como "segunda a sexta, das 8h às 12h e das 14h às 18h".',
  [SetupIssueCode.noVisibleService]:
    'Que atendimento você oferece? Me diga o nome, o preço e quanto tempo dura.',
  [SetupIssueCode.zeroPrice]: 'Quanto custa esse atendimento?',
  [SetupIssueCode.shortNoticePolicy]:
    'Com quanto tempo de antecedência a pessoa precisa avisar para desmarcar?',
  [SetupIssueCode.firstVisitMissing]:
    'Você tem uma primeira consulta ou avaliação? Me diga o nome, o preço e a duração.',
};
const ADDRESS_GAP: ConfigGap = {
  text: 'Falta o endereço do consultório, que o assistente passa a quem marca.',
  ask: 'Qual é o endereço completo, com número, bairro e cidade?',
  blocker: false,
  link: SCREEN_LINK[ConfigScreen.address],
};

/** Someone who only works online or at the client's home has no address to give. */
function needsAddress(state: ConfigState): boolean {
  const formats = parseBusinessProfile(state.profile.businessProfile).serviceFormats;
  const receives = formats.length === 0 || formats.includes(ServiceFormat.inPerson);
  return receives && !state.place?.address;
}

export function configGaps(issues: readonly SetupIssue[], state: ConfigState): ConfigGap[] {
  const gaps = issues.map(({ code, severity, text, fix }): ConfigGap => {
    const ask = ASK[code];
    const blocker = severity === Severity.blocker;
    return { text, blocker, link: SCREEN_LINK[fix], ...(ask ? { ask } : {}) };
  });
  const all = needsAddress(state) ? [...gaps, ADDRESS_GAP] : gaps;
  return all.toSorted((one, other) => rank(one) - rank(other));
}

/** What the chat settles by itself comes first; what only a screen settles, after. */
const RANK = { askedBlocker: 0, asked: 1, screenBlocker: 2, screen: 3 } as const;
function rank({ ask, blocker }: ConfigGap): number {
  if (ask) return blocker ? RANK.askedBlocker : RANK.asked;
  return blocker ? RANK.screenBlocker : RANK.screen;
}
