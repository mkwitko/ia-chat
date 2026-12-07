import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PasswordInput, passwordToggle } from '@/components/ui/password-input';
import { PasswordCopy } from '@/copy';
import { CheckEmailCopy } from './account-copy';
import { passwordsMatch } from './account-fields';
import { CheckEmail, cooldownLeft, RESEND_COOLDOWN_SECONDS } from './check-email';

const MS_PER_SECOND = 1000;
const ELAPSED = 10;

describe('passwordsMatch', () => {
  it('requires identical values', () => {
    expect(passwordsMatch('abc12345', 'abc12345')).toBe(true);
    expect(passwordsMatch('abc12345', 'abc1234')).toBe(false);
  });
});

describe('PasswordInput', () => {
  it('flips type and label between hidden and shown', () => {
    expect(passwordToggle(false)).toEqual({ type: 'password', label: PasswordCopy.show });
    expect(passwordToggle(true)).toEqual({ type: 'text', label: PasswordCopy.hide });
  });
  it('starts hidden with an accessible, unpressed toggle', () => {
    const html = renderToStaticMarkup(<PasswordInput autoComplete="current-password" />);
    expect(html).toContain('type="password"');
    expect(html).toContain(`aria-label="${PasswordCopy.show}"`);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('autoComplete="current-password"');
  });
});

describe('CheckEmail', () => {
  it('says where the link went, offers a cooling-down resend and a sign-in link', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <CheckEmail
          email="a@b.com"
          after="/convite-equipe/1"
          loginHref="/entrar?next=%2Fconvite-equipe%2F1"
          onChangeEmail={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(html).toContain(CheckEmailCopy.body('a@b.com'));
    expect(html).toContain(CheckEmailCopy.resendIn(RESEND_COOLDOWN_SECONDS));
    expect(html).toContain('href="/entrar?next=%2Fconvite-equipe%2F1"');
    expect(html).toContain(CheckEmailCopy.changeEmail);
  });
  it('counts the cooldown down to zero', () => {
    const secondsToMs = (seconds: number) => seconds * MS_PER_SECOND;
    expect(cooldownLeft(0, 0)).toBe(RESEND_COOLDOWN_SECONDS);
    expect(cooldownLeft(0, secondsToMs(ELAPSED))).toBe(RESEND_COOLDOWN_SECONDS - ELAPSED);
    expect(cooldownLeft(0, secondsToMs(RESEND_COOLDOWN_SECONDS + ELAPSED))).toBe(0);
  });
});
