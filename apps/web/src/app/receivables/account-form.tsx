import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { cepDigits, CEP_LENGTH, lookupCep, maskCep } from '@/lib/cep';
import { notifyError } from '@/lib/notify';
import { usePlaces, useProfile } from '../profile/profile-api';
import { AddressFields, ContactFields, PersonFields } from './account-fields';
import { useOpenAccount } from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';
import { accountInput, type AccountDraft } from './receivables-model';

const CEP_IN_TEXT = /CEP\s*(\d{5}-?\d{3})/i;
const EMPTY = '';
const EMPTY_DRAFT: AccountDraft = {
  name: EMPTY,
  email: EMPTY,
  document: EMPTY,
  birthDate: EMPTY,
  companyType: EMPTY,
  income: EMPTY,
  phone: EMPTY,
  cep: EMPTY,
  street: EMPTY,
  number: EMPTY,
  province: EMPTY,
};

/** Fills what we already know: the business name, the login e-mail and the CEP of the address. */
function usePrefill(draft: AccountDraft, set: (patch: Partial<AccountDraft>) => void) {
  const profile = useProfile().data?.name;
  const email = authClient.useSession().data?.user.email;
  const address = usePlaces().data?.locations[0]?.address;
  useEffect(() => {
    const cep = address ? CEP_IN_TEXT.exec(address)?.[1] : undefined;
    set({
      ...(draft.name || !profile ? {} : { name: profile }),
      ...(draft.email || !email ? {} : { email }),
      ...(draft.cep || !cep ? {} : { cep: maskCep(cep) }),
    });
  }, [profile, email, address]);
}

/** A full CEP fills street and neighbourhood when they are still empty. */
function useCepLookup(draft: AccountDraft, set: (patch: Partial<AccountDraft>) => void) {
  useEffect(() => {
    if (cepDigits(draft.cep).length !== CEP_LENGTH) return;
    void lookupCep(draft.cep).then((found) => {
      if (!found) return;
      set({
        ...(draft.street ? {} : { street: found.logradouro }),
        ...(draft.province ? {} : { province: found.bairro }),
      });
    });
  }, [draft.cep]);
}

/** One column, the data Asaas asks to open an account. */
export function AccountForm() {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const open = useOpenAccount();
  const set = (patch: Partial<AccountDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  usePrefill(draft, set);
  useCepLookup(draft, set);
  const input = accountInput(draft);
  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!input) return;
        open.mutate(input, {
          onSuccess: () => toast.success(Copy.activated),
          onError: () => {
            notifyError(Copy.activateFailed);
          },
        });
      }}
    >
      <h2 className="text-lg">{Copy.openTitle}</h2>
      <p className="text-muted-foreground">{Copy.openIntro}</p>
      <PersonFields draft={draft} set={set} />
      <ContactFields draft={draft} set={set} />
      <AddressFields draft={draft} set={set} />
      <Button type="submit" size="lg" disabled={!input} pending={open.isPending}>
        {Copy.activate}
      </Button>
    </form>
  );
}
