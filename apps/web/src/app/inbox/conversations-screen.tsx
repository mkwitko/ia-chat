import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { RevealItem } from '@/components/ui/reveal';
import { EmptyCopy, NavCopy } from '@/copy';
import { useNavigate, useParams } from 'react-router';
import { Shortcut, useShortcut } from '@/lib/shortcuts';
import { conversationPath } from '@/routes';
import { EmptyState, GhostRows } from '../screens/empty-state';
import { EmptyArt } from '../screens/empty-art';
import { SimulatorLink } from '../simulator/simulator-link';
import { ChoicePills } from '../screens/choice-pills';
import { Screen } from '../screens/screen';
import { HelpArticle } from '../screens/screen-help';
import { ConversationRow } from './conversation-row';
import { InboxState, useConversations, type ConversationSummary } from './inbox-api';
import { FilterCopy, InboxCopy } from './inbox-copy';
import { ListSkeleton, LoadError } from './query-states';

const Filter = { all: 'all', needsYou: 'needs_you', assistant: 'assistant' } as const;
type Filter = (typeof Filter)[keyof typeof Filter];

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: Filter.all, label: FilterCopy.all },
  { value: Filter.needsYou, label: FilterCopy.needsYou },
  { value: Filter.assistant, label: FilterCopy.assistant },
];

const NEEDS_YOU = new Set<InboxState>([InboxState.needsYou, InboxState.awaitingApproval]);

export const needsYou = (item: ConversationSummary) => NEEDS_YOU.has(item.state);

function applyFilter(items: readonly ConversationSummary[], filter: Filter) {
  if (filter === Filter.needsYou) return items.filter(needsYou);
  if (filter === Filter.assistant)
    return items.filter((item) => item.state === InboxState.assistant);
  return items;
}

/** Spec 10, "Conversas": the ones that need the professional come first. */
export function ConversationsScreen() {
  const conversations = useConversations();
  const [filter, setFilter] = useState<Filter>(Filter.all);
  return (
    <Screen
      title={NavCopy.conversations}
      help={HelpArticle.conversations}
      hint={InboxCopy.hint}
      className="lg:px-4 lg:pt-6 xl:px-4"
    >
      {conversations.isPending && <ListSkeleton />}
      {conversations.isError && (
        <LoadError message={InboxCopy.loadFailed} onRetry={() => void conversations.refetch()} />
      )}
      {conversations.data?.length === 0 && (
        <EmptyState
          {...EmptyCopy.conversations}
          art={EmptyArt.conversations}
          action={<SimulatorLink />}
          preview={<GhostRows rows={3} withAvatar />}
        />
      )}
      {conversations.data && conversations.data.length > 0 && (
        <>
          <FilterBar value={filter} onChange={setFilter} items={conversations.data} />
          <List items={applyFilter(conversations.data, filter)} />
        </>
      )}
    </Screen>
  );
}

interface FilterBarProps {
  value: Filter;
  onChange: (filter: Filter) => void;
  items: readonly ConversationSummary[];
}

/** Shared pills, each with how many conversations it holds. */
function FilterBar({ value, onChange, items }: Readonly<FilterBarProps>) {
  const options = FILTERS.map((option) => ({
    value: option.value,
    label: option.label,
    count: applyFilter(items, option.value).length,
  }));
  return (
    <ChoicePills
      name="inbox-filter"
      legend={FilterCopy.label}
      options={options}
      value={value}
      onChange={onChange}
      compact
    />
  );
}

/** "j" and "k" open the next and the previous conversation of the list on screen. */
function useListKeys(items: readonly ConversationSummary[]) {
  const { id } = useParams();
  const navigate = useNavigate();
  const go = (step: number) => () => {
    const at = items.findIndex((item) => item.id === id);
    const next = items[Math.min(Math.max(at + step, 0), items.length - 1)];
    if (next) void navigate(conversationPath(next.id));
  };
  useShortcut(Shortcut.next, go(1), items.length > 0);
  useShortcut(Shortcut.previous, go(-1), items.length > 0);
}

function List({ items }: Readonly<{ items: readonly ConversationSummary[] }>) {
  useListKeys(items);
  if (items.length === 0)
    return (
      <div className="mx-4 grid justify-items-center gap-3 rounded-2xl bg-card p-5 text-center shadow-card md:mx-0 md:p-6">
        <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
          <SearchX className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="text-muted-foreground">{InboxCopy.emptyFilter}</p>
      </div>
    );
  return (
    <ul className="panel divide-y lg:mx-0 lg:rounded-none lg:bg-transparent lg:shadow-none">
      {items.map((item, index) => (
        <RevealItem key={item.id} index={index}>
          <ConversationRow item={item} />
        </RevealItem>
      ))}
    </ul>
  );
}
