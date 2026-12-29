import { ChevronLeft, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CHAT_TOPICS, type ChatTopic } from './chat-topics';
import { PromptRows, TemplateRows, type PickProps } from './template-rows';
import { TemplateCopy as Copy } from './templates/template-copy';
import { TemplateForm } from './templates/template-form';
import { matches } from './templates/template-model';
import type { Template } from './templates/template-types';

const ESCAPE = 'Escape';

/** The subjects as blocks: in the empty conversation and at the start of the menu. */
export function TopicTiles({ onPick }: Readonly<{ onPick: (topic: string) => void }>) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {CHAT_TOPICS.map(({ id, title, icon: Icon }) => (
        <li key={id} className="flex">
          <button
            type="button"
            className="flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-card px-3 py-2 text-left text-sm leading-snug font-semibold transition-colors hover:border-line-strong hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => {
              onPick(id);
            }}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-jade-soft text-jade-ink">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="min-w-0 hyphens-auto">{title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

interface MenuProps {
  id: string;
  /** The subject to open at; null starts with all of them. */
  start: string | null;
  onClose: () => void;
}

/** H-291: subject, then template, then its fields. Takes the place of the field while open. */
export function TemplateMenu({ id, start, onClose }: Readonly<MenuProps>) {
  const [topicId, setTopicId] = useState(start);
  const [template, setTemplate] = useState<Template>();
  const topic = CHAT_TOPICS.find((one) => one.id === topicId);
  const back = () => {
    if (template) setTemplate(undefined);
    else setTopicId(null);
  };
  const title = template?.label ?? topic?.title ?? Copy.title;
  return (
    <section
      id={id}
      aria-label={title}
      className="grid max-h-[70dvh] grid-rows-[auto_minmax(0,1fr)] rounded-3xl border border-line-strong bg-card shadow-card"
      onKeyDown={(event) => {
        if (event.key === ESCAPE) onClose();
      }}
    >
      <Header
        key={title}
        title={title}
        onBack={topic || template ? back : undefined}
        onClose={onClose}
      />
      <div className="overflow-y-auto px-4 pb-4">
        {template && <TemplateForm key={template.id} template={template} onDone={onClose} />}
        {!template && topic && <Topic topic={topic} onTemplate={setTemplate} onPrompt={onClose} />}
        {!template && !topic && (
          <Start onTopic={setTopicId} onTemplate={setTemplate} onPrompt={onClose} />
        )}
      </div>
    </section>
  );
}

interface HeaderProps {
  title: string;
  onBack: (() => void) | undefined;
  onClose: () => void;
}

/** Each step moves the focus to its title: a screen reader says where the owner is. */
function Header({ title, onBack, onClose }: Readonly<HeaderProps>) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <header className="flex items-center gap-2 p-2">
      {onBack && (
        <Button
          variant="ghost"
          size="icon"
          className="bg-transparent"
          aria-label={Copy.back}
          onClick={onBack}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Button>
      )}
      <h2
        ref={heading}
        tabIndex={-1}
        className="min-w-0 flex-1 px-2 text-base font-semibold text-pretty outline-none"
      >
        {title}
      </h2>
      <Button
        variant="ghost"
        size="icon"
        className="bg-transparent"
        aria-label={Copy.close}
        onClick={onClose}
      >
        <X aria-hidden="true" />
      </Button>
    </header>
  );
}

function Topic({ topic, ...pick }: Readonly<PickProps & { topic: ChatTopic }>) {
  const { templates = [], prompts } = topic;
  return (
    <div className="grid gap-3">
      <TemplateRows templates={templates} onTemplate={pick.onTemplate} />
      {templates.length > 0 && prompts.length > 0 && (
        <h3 className="px-3 text-sm font-semibold text-muted-foreground">{Copy.ownWords}</h3>
      )}
      <PromptRows prompts={prompts} onPrompt={pick.onPrompt} />
    </div>
  );
}

/** All the subjects, or what the search finds in any of them. */
function Start({ onTopic, ...pick }: Readonly<PickProps & { onTopic: (id: string) => void }>) {
  const [search, setSearch] = useState('');
  return (
    <div className="grid gap-3">
      <Input
        type="search"
        aria-label={Copy.search}
        placeholder={Copy.searchPlaceholder}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
      />
      {search.trim() ? <Found search={search.trim()} {...pick} /> : <TopicTiles onPick={onTopic} />}
    </div>
  );
}

function Found({ search, onTemplate, onPrompt }: Readonly<PickProps & { search: string }>) {
  const templates = CHAT_TOPICS.flatMap((topic) =>
    (topic.templates ?? []).filter((one) => matches(search, one.label, topic.title)),
  );
  const prompts = CHAT_TOPICS.flatMap((topic) =>
    topic.prompts.filter((one) => matches(search, one, topic.title)),
  );
  if (templates.length + prompts.length === 0)
    return (
      <p role="status" className="px-3 text-pretty text-muted-foreground">
        {Copy.nothing}
      </p>
    );
  return (
    <div className="grid gap-1">
      <TemplateRows templates={templates} onTemplate={onTemplate} />
      <PromptRows prompts={prompts} onPrompt={onPrompt} />
    </div>
  );
}
