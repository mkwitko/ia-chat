import { ChoicePills } from '../screens/choice-pills';
import { CrmCopy as Copy } from './crm-copy';

interface TagFilterProps {
  tags: readonly string[];
  value: string | null;
  onChange: (tag: string | null) => void;
}

/** H-58: the tags in use as pills, one tag at a time; hidden when there are none. */
export function TagFilter({ tags, value, onChange }: Readonly<TagFilterProps>) {
  if (tags.length === 0) return null;
  const options = [
    { value: null, label: Copy.filterAnyTag },
    ...tags.map((tag) => ({ value: tag, label: tag })),
  ];
  return (
    <ChoicePills
      name="customer-tag"
      legend={Copy.filterTags}
      options={options}
      value={value}
      onChange={onChange}
    />
  );
}
