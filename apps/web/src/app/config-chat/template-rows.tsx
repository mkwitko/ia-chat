import { ThreadPrimitive } from '@assistant-ui/react';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { focusField } from './chat-field';
import { promptLabel } from './chat-topics';
import type { Template } from './templates/template-types';

// The lines of the menu (H-291): a template to fill, or a sentence to complete in the field.

const ROW =
  'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-pretty transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

/** Puts the sentence in the field, for the owner to complete or just send. */
export function Prompt({ prompt, onPick, children, className }: Readonly<PromptProps>) {
  return (
    <ThreadPrimitive.Suggestion prompt={prompt} send={false} asChild>
      <button
        type="button"
        className={className}
        onClick={() => {
          onPick?.();
          focusField();
        }}
      >
        {children}
      </button>
    </ThreadPrimitive.Suggestion>
  );
}
interface PromptProps {
  prompt: string;
  onPick?: () => void;
  children: ReactNode;
  className: string;
}

export interface PickProps {
  onTemplate: (template: Template) => void;
  onPrompt: () => void;
}

export function TemplateRows({
  templates,
  onTemplate,
}: Readonly<{ templates: readonly Template[]; onTemplate: PickProps['onTemplate'] }>) {
  if (templates.length === 0) return null;
  return (
    <ul className="grid">
      {templates.map((template) => (
        <li key={template.id}>
          <button
            type="button"
            className={`${ROW} font-medium`}
            onClick={() => {
              onTemplate(template);
            }}
          >
            <span className="min-w-0 flex-1">{template.label}</span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PromptRows({
  prompts,
  onPrompt,
}: Readonly<{ prompts: readonly string[]; onPrompt: () => void }>) {
  if (prompts.length === 0) return null;
  return (
    <ul className="grid">
      {prompts.map((prompt) => (
        <li key={prompt}>
          <Prompt prompt={prompt} onPick={onPrompt} className={ROW}>
            {promptLabel(prompt)}
          </Prompt>
        </li>
      ))}
    </ul>
  );
}
