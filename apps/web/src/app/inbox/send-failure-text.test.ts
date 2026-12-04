import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api';
import { sendFailureText } from './send-failure-text';

const BAD_GATEWAY = 502;
const FALLBACK = 'genérico';

describe('sendFailureText', () => {
  it('says what to do for a known reason', () => {
    const error = new ApiError(BAD_GATEWAY, 'send_failed', 'outside_window');
    expect(sendFailureText(error, FALLBACK)).toContain('24 horas');
  });

  it('falls back for unknown reasons and other errors', () => {
    expect(sendFailureText(new ApiError(BAD_GATEWAY, 'send_failed', 'unknown'), FALLBACK)).toBe(
      FALLBACK,
    );
    expect(sendFailureText(new Error('x'), FALLBACK)).toBe(FALLBACK);
  });
});
