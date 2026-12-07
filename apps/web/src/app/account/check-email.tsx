import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { CheckEmailCopy as Copy } from './account-copy';
import { panelUrl } from './auth-errors';
import { AuthFrame, FormAlert, FormNote } from './auth-frame';
import { useAuthAction } from './use-auth-action';

export const RESEND_COOLDOWN_SECONDS = 30;
const TICK_MS = 1000;

/** Seconds left on a cooldown that starts at `start` (a `Date.now()`), never below zero. */
export function cooldownLeft(start: number, now: number, total = RESEND_COOLDOWN_SECONDS) {
  return Math.max(0, total - Math.floor((now - start) / TICK_MS));
}

function useResendCooldown() {
  const [start, setStart] = useState(() => Date.now());
  const [left, setLeft] = useState(RESEND_COOLDOWN_SECONDS);
  useEffect(() => {
    const timer = setInterval(() => {
      setLeft(cooldownLeft(start, Date.now()));
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [start]);
  const restart = () => {
    setStart(Date.now());
    setLeft(RESEND_COOLDOWN_SECONDS);
  };
  return { left, restart };
}

interface CheckEmailProps {
  email: string;
  /** Where the verification link lands: the invite page itself, or the guided setup. */
  after: string;
  /** Sign-in page, back to the invitation afterwards. */
  loginHref: string;
  /** Wrong address: back to the form to type another. */
  onChangeEmail: () => void;
}

/** After sign-up: the link is in the inbox; resend (with a cooldown) if it did not arrive. */
export function CheckEmail({ email, after, loginHref, onChangeEmail }: Readonly<CheckEmailProps>) {
  const [resent, setResent] = useState(false);
  const cooldown = useResendCooldown();
  const action = useAuthAction();
  const resend = async () => {
    const ok = await action.run(() =>
      authClient.sendVerificationEmail({ email, callbackURL: panelUrl(after) }),
    );
    setResent(ok);
    if (ok) cooldown.restart();
  };
  const waiting = cooldown.left > 0;
  return (
    <AuthFrame title={Copy.title}>
      <p>{Copy.body(email)}</p>
      <p className="text-sm text-muted-foreground">{Copy.spamHint}</p>
      <FormNote message={resent ? Copy.resent : null} />
      <FormAlert message={action.error} />
      <Button variant="outline" disabled={action.pending || waiting} onClick={() => void resend()}>
        {waiting ? Copy.resendIn(cooldown.left) : Copy.resend}
      </Button>
      <Button variant="ghost" onClick={onChangeEmail}>
        {Copy.changeEmail}
      </Button>
      <Link
        to={loginHref}
        className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-primary"
      >
        {Copy.confirmed}
      </Link>
    </AuthFrame>
  );
}
