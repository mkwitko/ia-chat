import { describe, expect, it } from 'vitest';
import { DiscountKind } from '../discounts.ts';
import {
  activationBlocker,
  checkSetup,
  SetupIssueCode,
  Severity,
  type SetupSnapshot,
} from './setup-check.ts';

// H-128 (JOR-04): pure rules over a picture of the setup. Each rule has a case that fires and
// one that does not. Fictional data only.

const MINUTE_8H = 480;
const MINUTE_18H = 1_080;
const service = {
  id: 's1',
  name: 'Avaliação inicial',
  priceCents: 18_000,
  performers: 1,
  preparationMentionsHealth: false,
};

const ready: SetupSnapshot = {
  whatsappConnected: true,
  hoursSet: true,
  services: [service],
  packagesCents: [80_000],
  discounts: [],
  cancelNoticeMinutes: 1_440,
  writtenPolicy: true,
  knowledge: [],
  hours: [{ startMinute: MINUTE_8H, endMinute: MINUTE_18H }],
  pixChargeOn: false,
  pixKeySet: false,
  calendarError: false,
  healthArea: true,
};

const codes = (snapshot: Partial<SetupSnapshot>) =>
  checkSetup({ ...ready, ...snapshot }).map((issue) => issue.code);

describe('checkSetup', () => {
  it('finds nothing in a ready setup', () => {
    expect(checkSetup(ready)).toEqual([]);
  });

  it('blocks without WhatsApp, hours, a visible service or someone to do it', () => {
    expect(codes({ whatsappConnected: false })).toEqual([SetupIssueCode.whatsappMissing]);
    expect(codes({ hoursSet: false })).toEqual([SetupIssueCode.hoursMissing]);
    expect(codes({ services: [] })).toContain(SetupIssueCode.noVisibleService);
    expect(codes({ services: [{ ...service, performers: 0 }] })).toEqual([
      SetupIssueCode.serviceWithoutProfessional,
    ]);
    const blockers = checkSetup({ ...ready, whatsappConnected: false, services: [] });
    expect(blockers.every((issue) => issue.severity === Severity.blocker)).toBe(true);
  });

  it('warns about a visible service for R$ 0,00', () => {
    const issues = checkSetup({ ...ready, services: [{ ...service, priceCents: 0 }] });
    expect(issues).toEqual([
      expect.objectContaining({ code: SetupIssueCode.zeroPrice, severity: Severity.warning }),
    ]);
    expect(issues[0]?.text).toContain('Avaliação inicial');
  });

  it('warns about a written policy with less than 24 hours of notice', () => {
    expect(codes({ cancelNoticeMinutes: 120 })).toEqual([SetupIssueCode.shortNoticePolicy]);
    expect(codes({ cancelNoticeMinutes: 120, writtenPolicy: false })).toEqual([]);
  });

  it('warns about an amount in the knowledge base that nothing registered has', () => {
    const item = (cents: number[]) => [{ question: 'Quanto custa?', cents, times: [] }];
    expect(codes({ knowledge: item([18_000, 80_000]) })).toEqual([]);
    const issues = checkSetup({ ...ready, knowledge: item([15_000]) });
    expect(issues.map((issue) => issue.code)).toEqual([SetupIssueCode.knowledgePrice]);
    expect(issues[0]?.text).toContain('R$ 150,00');
  });

  it('accepts a discount amount and the discounted price', () => {
    const discounts = [
      {
        id: 'd1',
        serviceId: null,
        kind: DiscountKind.percent,
        value: 10,
        condition: null,
        active: true,
      },
    ];
    const knowledge = [{ question: 'Tem desconto?', cents: [1_800, 16_200], times: [] }];
    expect(codes({ discounts, knowledge })).toEqual([]);
  });

  it('warns about a time in the knowledge base outside the hours', () => {
    const item = (times: string[]) => [{ question: 'Horário?', cents: [], times }];
    expect(codes({ knowledge: item(['08:00', '18:00']) })).toEqual([]);
    expect(codes({ knowledge: item(['20:00']) })).toEqual([SetupIssueCode.knowledgeTime]);
  });

  it('warns about health words in a preparation', () => {
    const services = [{ ...service, preparationMentionsHealth: true }];
    expect(codes({ services })).toEqual([SetupIssueCode.healthPreparation]);
  });

  it('warns about the Pix charge on without a key', () => {
    expect(codes({ pixChargeOn: true })).toEqual([SetupIssueCode.pixWithoutKey]);
    expect(codes({ pixChargeOn: true, pixKeySet: true })).toEqual([]);
  });

  it('warns about a Google Agenda that needs reconnecting', () => {
    expect(codes({ calendarError: true })).toEqual([SetupIssueCode.calendarError]);
  });

  it('warns a health area without a first-visit service', () => {
    const services = [{ ...service, name: 'Sessão' }];
    expect(codes({ services })).toEqual([SetupIssueCode.firstVisitMissing]);
    expect(codes({ services, healthArea: false })).toEqual([]);
  });

  it('lists blockers first, and the first blocker is what stops the activation', () => {
    const issues = checkSetup({ ...ready, cancelNoticeMinutes: 60, hoursSet: false });
    expect(issues[0]?.severity).toBe(Severity.blocker);
    expect(activationBlocker(issues)).toBe(SetupIssueCode.hoursMissing);
    expect(activationBlocker(checkSetup({ ...ready, cancelNoticeMinutes: 60 }))).toBeNull();
  });
});
