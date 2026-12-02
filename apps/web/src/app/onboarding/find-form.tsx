import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useProfilePatch, type BusinessProfile } from '../profile/profile-api';
import { notifySaved, notifySaveError } from '../setup/feedback';
import { AreaField, TextField } from '../setup/fields';
import { PrefillCopy as Copy } from './prefill-copy';

// Owner, 02/12/2026: site, Google Maps, Instagram and the other networks each in its own field.
// The links go to the business profile (the assistant states them); the site, else the Maps link,
// else the pasted bio is what "Buscar meus dados" reads.

const MAX_LINK = 300;
const MAX_BIO = 4_000;
const HTTP = /^https?:\/\//i;
const HTTPS = 'https://';

const Field = {
  site: 'site',
  maps: 'maps',
  instagram: 'instagram',
  others: 'others',
  bio: 'bio',
} as const;
type Field = (typeof Field)[keyof typeof Field];
type Values = Record<Field, string>;
const EMPTY: Values = { site: '', maps: '', instagram: '', others: '', bio: '' };

const withScheme = (url: string) => (HTTP.test(url) ? url : HTTPS + url);

/** Only the filled links; the site gets its https:// (the profile accepts http(s) links only). */
function linksOf(values: Values): Partial<BusinessProfile> {
  const site = values.site.trim();
  return {
    ...(site ? { website: withScheme(site) } : {}),
    ...(values.instagram.trim() ? { social: values.instagram.trim() } : {}),
    ...(values.others.trim() ? { otherSocial: values.others.trim() } : {}),
  };
}

/** What to read for the suggestions: the site, else the Maps link, else the pasted bio. */
export function sourceOf(values: Values): string {
  const site = values.site.trim();
  if (site) return withScheme(site);
  return values.maps.trim() || values.bio.trim();
}

interface FormProps {
  pending: boolean;
  error: string | null;
  onSearch: (source: string) => void;
}

/** The fields, and what submitting does: save the links, then read the source if there is one. */
function useFindForm(onSearch: (source: string) => void) {
  const [values, setValues] = useState(EMPTY);
  const { patch } = useProfilePatch();
  const set = (field: Field) => (value: string) => {
    setValues({ ...values, [field]: value });
  };
  const source = sourceOf(values);
  const links = linksOf(values);
  const submit = () => {
    if (Object.keys(links).length > 0)
      patch(links, {
        onSuccess: () => {
          if (!source) notifySaved();
        },
        onError: notifySaveError,
      });
    if (source) onSearch(source);
  };
  return { values, set, source, links, submit };
}

export function FindForm({ pending, error, onSearch }: Readonly<FormProps>) {
  const { values, set, source, links, submit } = useFindForm(onSearch);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <LinkFields values={values} set={set} />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="submit"
        className="justify-self-start"
        pending={pending}
        disabled={!source && Object.keys(links).length === 0}
      >
        {source ? Copy.search : Copy.saveLinks}
      </Button>
    </form>
  );
}

interface FieldsProps {
  values: Values;
  set: (field: Field) => (value: string) => void;
}

const LINKS: readonly { field: Field; label: string; placeholder: string; url?: boolean }[] = [
  { field: Field.site, label: Copy.site, placeholder: Copy.sitePlaceholder, url: true },
  { field: Field.maps, label: Copy.maps, placeholder: Copy.mapsPlaceholder, url: true },
  { field: Field.instagram, label: Copy.instagram, placeholder: Copy.instagramPlaceholder },
  { field: Field.others, label: Copy.others, placeholder: Copy.othersPlaceholder },
];

function LinkFields({ values, set }: Readonly<FieldsProps>) {
  return (
    <>
      {LINKS.map((link) => (
        <TextField
          key={link.field}
          id={`find-${link.field}`}
          label={link.label}
          placeholder={link.placeholder}
          value={values[link.field]}
          onChange={set(link.field)}
          maxLength={MAX_LINK}
          autoCapitalize="off"
          spellCheck={false}
          {...(link.url ? { inputMode: 'url' as const } : {})}
        />
      ))}
      <AreaField
        id="find-bio"
        label={Copy.bio}
        hint={Copy.bioHint}
        value={values.bio}
        onChange={set(Field.bio)}
        rows={3}
        maxLength={MAX_BIO}
      />
    </>
  );
}
