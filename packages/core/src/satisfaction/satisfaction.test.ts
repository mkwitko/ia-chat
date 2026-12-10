import { describe, expect, it } from 'vitest';
import { Feature, featureStates } from '../features.ts';
import { PlanId } from '../plans.ts';
import { parseBusinessProfile } from '../profile/business-profile.ts';
import { SIGNUP_TEMPLATES } from '../whatsapp/signup.ts';
import {
  SATISFACTION_BUTTONS,
  SatisfactionScore,
  SatisfactionSurveyTemplate,
  readSatisfactionAnswer,
  satisfactionThanks,
  satisfactionThanksWithReview,
  surveyText,
} from './satisfaction.ts';

// JOR-07 (H-134): one question, three options, read by code; nothing the patient types is kept.

describe('satisfaction answer (H-134)', () => {
  it('reads the button title, its id and the digit of the QR text', () => {
    expect(readSatisfactionAnswer('Ótimo')).toBe(SatisfactionScore.great);
    expect(readSatisfactionAnswer('ótimo')).toBe(SatisfactionScore.great);
    expect(readSatisfactionAnswer(' bom! ')).toBe(SatisfactionScore.good);
    expect(readSatisfactionAnswer('poderia melhorar')).toBe(SatisfactionScore.poor);
    expect(readSatisfactionAnswer('1')).toBe(SatisfactionScore.great);
    expect(readSatisfactionAnswer('2')).toBe(SatisfactionScore.good);
    expect(readSatisfactionAnswer('3.')).toBe(SatisfactionScore.poor);
  });

  it('leaves anything else to the normal reply (H-117): no guessing from free text', () => {
    for (const text of ['bom dia', '3 ainda dói', 'foi ótimo, obrigado', '4', '', 'otimo demais'])
      expect(readSatisfactionAnswer(text)).toBeNull();
  });
});

describe('survey text', () => {
  it('has three short buttons on the official channel and numbers on the QR code', () => {
    expect(SATISFACTION_BUTTONS).toEqual(['Ótimo', 'Bom', 'Poderia melhorar']);
    for (const title of SATISFACTION_BUTTONS) expect(title.length).toBeLessThanOrEqual(20);
    const qr = surveyText({ businessName: 'Consultório Exemplo', buttons: false });
    expect(qr).toContain('1');
    expect(qr).toContain('3');
    expect(surveyText({ businessName: 'Consultório Exemplo', buttons: true })).not.toContain('1 ');
  });

  it('never ties a benefit to the answer and offers a way out', () => {
    const all = [
      surveyText({ businessName: 'X', buttons: false }),
      SatisfactionSurveyTemplate.body,
    ];
    for (const text of [...all, ...Object.values(SatisfactionScore).map(satisfactionThanks)]) {
      expect(text).not.toMatch(/desconto|brinde|cupom|prêmio|grátis/i);
    }
    expect(all[0]).toMatch(/PARAR|não receber/i);
  });

  it('the review link goes with every score, the same text shape (no gating)', () => {
    const link = 'https://g.page/r/exemplo-ficticio/review';
    for (const score of Object.values(SatisfactionScore)) {
      const text = satisfactionThanksWithReview(score, link);
      expect(text).toContain(link);
      expect(text).toContain(satisfactionThanks(score));
      expect(text).not.toMatch(/desconto|brinde|cupom|prêmio|grátis/i);
    }
  });

  it('the MARKETING template is a draft: never created at signup', () => {
    expect(SatisfactionSurveyTemplate.name).toBe('pesquisa_satisfacao');
    expect(SatisfactionSurveyTemplate.category).toBe('MARKETING');
    expect(SIGNUP_TEMPLATES.map((t) => t.name)).not.toContain(SatisfactionSurveyTemplate.name);
  });
});

describe('feature and package interval', () => {
  it('satisfaction_survey is Pro and off until the owner turns it on', () => {
    const state = featureStates(PlanId.pro, {}).find(
      (item) => item.feature === Feature.satisfactionSurvey,
    );
    expect(state).toMatchObject({ included: true, enabled: false });
  });

  it('a package carries the professional-defined return interval, within 7..365 days', () => {
    const ok = parseBusinessProfile({
      packages: [{ name: 'Pacote 10', priceCents: 100_000, sessions: 10, returnAfterDays: 60 }],
    });
    expect(ok.packages[0]?.returnAfterDays).toBe(60);
    const bad = parseBusinessProfile({
      packages: [{ name: 'Pacote 10', priceCents: 100_000, sessions: 10, returnAfterDays: 3 }],
    });
    expect(bad.packages).toEqual([]);
  });
});
