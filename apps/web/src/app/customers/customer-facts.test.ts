import { describe, expect, it } from 'vitest';
import type { MessageView } from '../inbox/inbox-api';
import { attendanceOf, messagesOf } from './customer-facts';

const appointment = (status: string) => ({
  id: status,
  startsAt: '2026-11-10T13:00:00Z',
  status,
  serviceName: 'Avaliação',
});

const message = (author: MessageView['author'], at: string) =>
  ({ id: at, author, type: 'text', text: null, media: null, at, imported: false }) as MessageView;

describe('customer facts', () => {
  it('counts only marked appointments as came or missed', () => {
    const list = ['completed', 'completed', 'no_show', 'scheduled', 'cancelled'].map(appointment);
    expect(attendanceOf(list)).toEqual({ came: 2, missed: 1 });
  });

  it('counts the conversation and keeps the last message time', () => {
    const list = [message('patient', 'a'), message('assistant', 'b'), message('patient', 'c')];
    expect(messagesOf(list)).toEqual({ fromPatient: 2, total: 3, lastAt: 'c' });
    expect(messagesOf([])).toEqual({ fromPatient: 0, total: 0, lastAt: null });
  });
});
