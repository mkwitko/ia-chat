import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { feedback } from '../setup/feedback';
import { TextField } from '../setup/fields';
import { Section } from '../screens/section';
import { useUpdateCustomer } from './customers-api';
import { CustomerCopy as Copy } from './customers-copy';
import type { CustomerDetail } from './customers-types';

const EMAIL_MAX_LENGTH = 254;

/** H-82: optional e-mail; the assistant asks for it, the owner can fix or fill it here. */
export function EmailSection({ customer }: Readonly<{ customer: CustomerDetail }>) {
  const update = useUpdateCustomer(customer.id);
  const [email, setEmail] = useState(customer.email ?? '');
  return (
    <Section title={Copy.emailHeading}>
      <form
        className="grid gap-3 px-4 md:px-0"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate(
            { email: email.trim() },
            { onSuccess: () => toast.success(Copy.emailSaved), onError: feedback.onError },
          );
        }}
      >
        <TextField
          id="customer-email"
          type="email"
          autoComplete="off"
          label={Copy.emailLabel}
          hint={Copy.emailHint}
          value={email}
          maxLength={EMAIL_MAX_LENGTH}
          onChange={setEmail}
        />
        <Button type="submit" variant="outline" pending={update.isPending}>
          {Copy.emailSave}
        </Button>
      </form>
    </Section>
  );
}
