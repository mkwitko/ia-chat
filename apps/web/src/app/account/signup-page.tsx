import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { Route } from '@/routes';
import { loginPathWithNext } from '../login/next-path';
import { TextField } from '../setup/fields';
import { AccountCopy, SignUpCopy as Copy } from './account-copy';
import { EmailField, NewPasswordFields, usePasswordPair } from './account-fields';
import { panelUrl } from './auth-errors';
import { AuthFrame, FormAlert } from './auth-frame';
import { CheckEmail } from './check-email';
import { InviteOnly } from './invite-only';
import { useAuthAction } from './use-auth-action';

const GOOGLE = 'google';

/** /criar-conta: sign-up is invite-only (H-37); the invite link opens InviteSignUp instead. */
export function SignUpPage() {
  return <InviteOnly />;
}

interface InviteSignUpProps {
  practiceName: string;
  email: string | null;
  /** Where Google sends the person back if the sign-up is refused (the invite page itself). */
  returnTo: string;
  /** A team invitation: the page itself, instead of the guided setup, after Google or the e-mail link. */
  team?: { subtitle: string };
  /** "Já tenho conta": the sign-in page, back to this invitation afterwards. */
  loginHref?: string;
}

/**
 * Spec 09, step 1, from an invite: Google or e-mail. The invite page already armed the http-only
 * cookie that lets the API create the account and the consultório; the guided setup follows.
 */
export function InviteSignUp(props: Readonly<InviteSignUpProps>) {
  const {
    practiceName,
    email,
    returnTo,
    team,
    loginHref = loginPathWithNext(Route.login, returnTo),
  } = props;
  const [sentTo, setSentTo] = useState<string | null>(null);
  const after = team ? returnTo : Route.start;
  const changeEmail = () => {
    setSentTo(null);
  };
  if (sentTo)
    return (
      <CheckEmail email={sentTo} after={after} loginHref={loginHref} onChangeEmail={changeEmail} />
    );
  const google = () =>
    void authClient.signIn.social({
      provider: GOOGLE,
      callbackURL: panelUrl(team ? returnTo : Route.clinic),
      errorCallbackURL: panelUrl(returnTo),
    });
  return (
    <AuthFrame
      title={Copy.title}
      subtitle={team?.subtitle ?? Copy.subtitle(practiceName)}
      footer={{ to: loginHref, label: Copy.haveAccount }}
    >
      <Button type="button" variant="outline" onClick={google}>
        {Copy.google}
      </Button>
      <p className="text-center text-xs text-muted-foreground">{Copy.divider}</p>
      <SignUpForm initialEmail={email ?? ''} onSent={setSentTo} after={after} />
    </AuthFrame>
  );
}

interface FormProps {
  initialEmail: string;
  onSent: (email: string) => void;
  after: string;
}

function useSignUp({ onSent, after }: Pick<FormProps, 'onSent' | 'after'>) {
  const pair = usePasswordPair();
  const action = useAuthAction();
  const submit = async (name: string, email: string) => {
    if (!pair.matches) return;
    const { password } = pair;
    const ok = await action.run(() =>
      authClient.signUp.email({ name, email, password, callbackURL: panelUrl(after) }),
    );
    if (ok) onSent(email);
  };
  return { pair, action, submit };
}

function SignUpForm({ initialEmail, onSent, after }: Readonly<FormProps>) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const { pair, action, submit } = useSignUp({ onSent, after });
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(name, email);
      }}
    >
      <TextField
        id="signup-name"
        label={AccountCopy.name}
        value={name}
        onChange={setName}
        autoComplete="name"
        required
        maxLength={80}
      />
      <EmailField id="signup-email" value={email} onChange={setEmail} />
      <NewPasswordFields id="signup-password" pair={pair} />
      <FormAlert message={action.error} />
      <Button type="submit" pending={action.pending}>
        {Copy.submit}
      </Button>
    </form>
  );
}
