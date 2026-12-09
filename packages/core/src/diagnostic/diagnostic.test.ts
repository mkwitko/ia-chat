import { describe, expect, it } from 'vitest';
import { PlanId } from '../plans.ts';
import { estimateMonthlyCents, sessionsToPayPlan } from './estimate.ts';
import { asksForBooking, DEFAULT_HOURS, diagnose, type Conversation } from './metrics.ts';
import { detectAuthors, parseChatExport } from './parse-export.ts';

// Fictional conversations only. 11/03/2024 is a Monday.
const ANDROID = `11/03/2024 09:00 - As mensagens e ligações são criptografadas de ponta a ponta.
11/03/2024 09:05 - Ana Teste: Oi, tem horário amanhã?
11/03/2024 09:10 - Dra. Bia: Tenho às 15h
posso encaixar você
sem problema
11/03/2024 20:00 - Ana Teste: Obrigada
11/03/2024 20:01 - Ana Teste: <Mídia oculta>
12/03/2024 08:30 - Ana Teste criou o grupo`;

const IPHONE = `[11/03/24, 09:05:10] Caio Teste: quero marcar uma sessão
[11/03/24, 09:20:00] ‎Dra. Bia: Claro!
[11/03/24, 21:00:00] Caio Teste: ‎imagem anexada`;

const at = (day: number, hour: number, minute = 0): number => Date.UTC(2024, 2, day, hour, minute);

describe('parseChatExport', () => {
  it('reads the Android format, joins multiline messages and drops system lines', () => {
    const messages = parseChatExport(ANDROID);
    expect(messages.map((m) => m.author)).toEqual([
      'Ana Teste',
      'Dra. Bia',
      'Ana Teste',
      'Ana Teste',
    ]);
    expect(messages[1]?.text).toBe('Tenho às 15h\nposso encaixar você\nsem problema');
    expect(messages[0]?.at).toBe(at(11, 9, 5));
  });

  it('reads the iPhone format with brackets, seconds and two-digit years', () => {
    const messages = parseChatExport(IPHONE);
    expect(messages).toHaveLength(3);
    expect(messages[0]).toMatchObject({ author: 'Caio Teste', at: at(11, 9, 5) });
    expect(messages[1]?.author).toBe('Dra. Bia');
  });

  it('handles CRLF and returns nothing for text that is not an export', () => {
    expect(
      parseChatExport('11/03/2024 09:05 - Ana: oi\r\n11/03/2024 09:06 - Bia: olá'),
    ).toHaveLength(2);
    expect(parseChatExport('lista de compras\nleite')).toEqual([]);
  });

  it('lists the names that wrote, most active first', () => {
    expect(detectAuthors(parseChatExport(ANDROID))).toEqual(['Ana Teste', 'Dra. Bia']);
  });
});

describe('asksForBooking', () => {
  it('matches the keyword list ignoring accents and case', () => {
    expect(asksForBooking('Tem HORÁRIO amanhã?')).toBe(true);
    expect(asksForBooking('Quero uma sessão')).toBe(true);
    expect(asksForBooking('obrigada')).toBe(false);
  });
});

describe('diagnose', () => {
  const owner = 'Dra. Bia';
  const run = (conversations: Conversation[]) =>
    diagnose({ conversations, owner, hours: DEFAULT_HOURS });

  it('counts messages outside business hours, bursts, the median reply and the weekday', () => {
    const result = run([
      { messages: parseChatExport(ANDROID) },
      { messages: parseChatExport(IPHONE) },
    ]);
    expect(result).toMatchObject({
      clientMessages: 5,
      // 20:00, 20:01 and 21:00 are after 18h.
      outsideHours: 3,
      // Bursts: Ana 09:05 -> reply 5 min; Ana 20:00 never answered; Caio 09:05 -> 15 min; Caio 21:00 never answered.
      medianFirstReplyMinutes: 10,
      bookingRequests: 2,
      unansweredBookingRequests: 0,
    });
    expect(result?.busiestWeekdays[0]).toEqual({ weekday: 1, messages: 5 });
  });

  it('counts a booking request answered after more than 2 hours, or never, as unanswered', () => {
    const slow = parseChatExport(
      `11/03/2024 09:00 - Ana: tem vaga?\n11/03/2024 12:00 - Dra. Bia: tenho\n11/03/2024 13:00 - Ana: ok`,
    );
    const never = parseChatExport('12/03/2024 10:00 - Caio: quero agendar');
    const result = run([{ messages: slow }, { messages: never }]);
    expect(result?.unansweredBookingRequests).toBe(2);
    expect(result?.periodDays).toBe(2);
    expect(result?.unansweredBookingPerMonth).toBe(30);
  });

  it('treats weekends as closed and has no median without a reply', () => {
    const result = run([{ messages: parseChatExport('16/03/2024 10:00 - Caio: oi') }]);
    expect(result?.outsideHours).toBe(1);
    expect(result?.medianFirstReplyMinutes).toBeNull();
  });

  it('returns null for empty input', () => {
    expect(run([{ messages: [] }])).toBeNull();
  });
});

describe('estimate', () => {
  it('multiplies price by unanswered requests per month over the assumption, in cents', () => {
    expect(
      estimateMonthlyCents({ sessionCents: 25_000, unansweredPerMonth: 6, conversionOneIn: 3 }),
    ).toBe(50_000);
    expect(
      estimateMonthlyCents({ sessionCents: 0, unansweredPerMonth: 6, conversionOneIn: 3 }),
    ).toBe(0);
  });

  it('says how many sessions pay a plan', () => {
    expect(sessionsToPayPlan(PlanId.essencial, 19_700)).toBe(1);
    expect(sessionsToPayPlan(PlanId.agenda, 15_000)).toBe(2);
    expect(sessionsToPayPlan(PlanId.agenda, 0)).toBe(0);
  });
});
