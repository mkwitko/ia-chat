import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api';
import { closedReason } from './chat-adapter';
import { ConfigChatCopy as Copy } from './config-chat-copy';

describe('why the settings chat is closed (H-279)', () => {
  it.each([
    [429, 'chat_month_limit', Copy.monthLimit],
    [429, 'chat_total_limit', Copy.totalLimit],
    [402, 'setup_fee_unpaid', Copy.locked],
  ])('%i %s', (status, code, text) => {
    expect(closedReason(new ApiError(status, code))?.text).toBe(text);
  });
  it('any other failure is just a failure', () => {
    expect(closedReason(new ApiError(502, 'suggest_failed'))).toBeNull();
    expect(closedReason(new Error('offline'))).toBeNull();
  });
});
