import { SlidersHorizontal } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SEARCH_FIELD, SHORTCUT_ATTR } from '@/lib/shortcuts';
import { ChoicePills } from '../screens/choice-pills';
import { TagFilter } from './customer-tag-filter';
import { CustomersCopy as Copy } from './customers-copy';
import { StageHelp, StageLabel } from './customers-labels';
import { Stage } from './customers-types';

const ALL = null;
const pill = (stage: Stage) => ({ value: stage, label: StageLabel[stage] });
// One row at 360 px: the stages people filter by most; the rest one tap away (round 6).
const MAIN: readonly { value: Stage | null; label: string }[] = [
  { value: ALL, label: Copy.filterAll },
  pill(Stage.booked),
  pill(Stage.notBooked),
];
const MORE = [Stage.newContact, Stage.attended, Stage.lost].map(pill);
const isMore = (stage: Stage | null) => MORE.some((option) => option.value === stage);

interface FiltersProps {
  text: string;
  onText: (text: string) => void;
  autoFocus: boolean;
  stage: Stage | null;
  onStage: (stage: Stage | null) => void;
  /** Tags in use (CRM on); empty hides the tag pills. */
  tags: readonly string[];
  tag: string | null;
  onTag: (tag: string | null) => void;
}

/** Search, the main stages, and "Mais filtros" with the other stages and the tags. */
export function CustomerFilters(props: Readonly<FiltersProps>) {
  const { stage, onStage, tag } = props;
  const hiddenActive = isMore(stage) || tag !== ALL;
  const [open, setOpen] = useState(hiddenActive);
  const panelId = useId();
  return (
    <>
      <SearchRow
        {...props}
        filtered={hiddenActive}
        open={open}
        panelId={panelId}
        onToggle={() => {
          setOpen(!open);
        }}
      />
      <ChoicePills<Stage | null | undefined>
        name="customer-stage"
        legend={Copy.filterLabel}
        options={MAIN}
        // A stage chosen under "Mais filtros" leaves none of these marked.
        value={isMore(stage) ? undefined : stage}
        onChange={(value) => {
          onStage(value ?? ALL);
        }}
        compact
      />
      <div id={panelId} hidden={!open}>
        <ChoicePills
          name="customer-stage-more"
          legend={Copy.moreFilters}
          options={MORE}
          value={stage}
          onChange={onStage}
        />
        <TagFilter tags={props.tags} value={tag} onChange={props.onTag} />
      </div>
      <StageNote stage={stage} />
    </>
  );
}

/** What the chosen stage means, under the pills (the whole list is in the "?" help). */
function StageNote({ stage }: Readonly<{ stage: Stage | null }>) {
  if (!stage) return null;
  return (
    <p className="px-4 pb-2 text-sm text-pretty text-muted-foreground md:px-0">
      {StageHelp[stage]}
    </p>
  );
}

interface SearchRowProps extends Pick<FiltersProps, 'text' | 'onText' | 'autoFocus'> {
  /** A filter under "Mais filtros" is on: the button says so in ink. */
  filtered: boolean;
  open: boolean;
  panelId: string;
  onToggle: () => void;
}

/** The search field and, beside it, the "Mais filtros" toggle (icon only on the phone). */
function SearchRow({
  text,
  onText,
  autoFocus,
  filtered,
  open,
  panelId,
  onToggle,
}: Readonly<SearchRowProps>) {
  return (
    <div className="flex gap-2 px-4 pb-1 md:px-0">
      <Input
        {...{ [SHORTCUT_ATTR]: SEARCH_FIELD }}
        autoFocus={autoFocus}
        type="search"
        aria-label={Copy.searchLabel}
        placeholder={Copy.searchLabel}
        value={text}
        onChange={(event) => {
          onText(event.target.value);
        }}
      />
      <Button
        variant={filtered ? 'default' : 'outline'}
        aria-expanded={open}
        aria-controls={panelId}
        className="min-w-11 px-3"
        onClick={onToggle}
      >
        <SlidersHorizontal className="size-5" aria-hidden="true" />
        <span className="max-sm:sr-only">{Copy.moreFilters}</span>
      </Button>
    </div>
  );
}
