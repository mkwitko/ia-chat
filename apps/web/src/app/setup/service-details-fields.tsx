import { MoreOptions } from '../screens/editor-screen';
import { AreaField } from './fields';
import { SERVICE_DETAIL_MAX_CHARS, type DetailKey, type Details } from './service-details';
import { ServiceDetailsCopy as Copy } from './service-details-copy';

const ROWS = 2;

const FIELDS: readonly { key: DetailKey; label: string; placeholder: string; hint?: string }[] = [
  { key: 'whatToBring', label: Copy.whatToBring, placeholder: Copy.whatToBringPlaceholder },
  {
    key: 'preparation',
    label: Copy.preparation,
    placeholder: Copy.preparationPlaceholder,
    hint: Copy.preparationHint,
  },
  { key: 'attire', label: Copy.attire, placeholder: Copy.attirePlaceholder },
  {
    key: 'cancellationPolicy',
    label: Copy.cancellation,
    placeholder: Copy.cancellationPlaceholder,
    hint: Copy.cancellationHint,
  },
];

/** H-80: four optional short answers, folded so the service form stays one task. */
export function ServiceDetailsFields({
  details,
  onChange,
}: Readonly<{ details: Details; onChange: (key: DetailKey, value: string) => void }>) {
  return (
    <MoreOptions label={Copy.detailsSummary}>
      <p className="text-sm text-muted-foreground">{Copy.detailsIntro}</p>
      {FIELDS.map(({ key, label, placeholder, hint }) => (
        <AreaField
          key={key}
          id={`service-${key}`}
          label={label}
          placeholder={placeholder}
          {...(hint ? { hint } : {})}
          value={details[key]}
          maxLength={SERVICE_DETAIL_MAX_CHARS}
          rows={ROWS}
          onChange={(value) => {
            onChange(key, value);
          }}
        />
      ))}
    </MoreOptions>
  );
}
