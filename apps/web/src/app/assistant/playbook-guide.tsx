import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { PlaybookCopy as Copy } from './playbook-copy';
import { PlaybookTemplate, templateSteps } from './playbook-defaults';
import type { SpecialtyGroup } from './specialty-group';

/** What a roteiro is, with one step and the message the patient reads from it. */
export function PlaybookExplainer({ fresh }: Readonly<{ fresh: boolean }>) {
  return (
    <section className="grid gap-5">
      <div className="grid justify-items-center gap-4 text-center sm:flex sm:items-center sm:gap-6 sm:text-left">
        <EmptyArtDrawing art={EmptyArt.playbook} />
        <div className="grid gap-2">
          <h2 className="text-lg">{Copy.whatHeading}</h2>
          <p className="text-pretty text-muted-foreground">{Copy.whatBody}</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <p className="grid gap-1 rounded-xl bg-muted/50 p-4">
          <span className="text-xs font-semibold text-muted-foreground">{Copy.exampleStep}</span>
          <span>{Copy.exampleStepText}</span>
        </p>
        <p className="grid gap-1 rounded-xl rounded-bl-md bg-jade-soft p-4">
          <span className="text-xs font-semibold text-jade-ink">{Copy.exampleReply}</span>
          <span>{Copy.exampleReplyText}</span>
        </p>
      </div>
      <p className="flex gap-3 rounded-xl bg-jade-soft p-4 text-sm text-jade-ink">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        {fresh ? `${Copy.ready} ${Copy.rulesNote}` : Copy.rulesNote}
      </p>
    </section>
  );
}

interface TemplatesProps {
  group: SpecialtyGroup;
  onPick: (template: PlaybookTemplate) => void;
}

/** Ready roteiros to start from; picking one replaces the draft, saved only on "Salvar". */
export function PlaybookTemplates({ group, onPick }: Readonly<TemplatesProps>) {
  return (
    <section className="grid gap-3">
      <div className="grid gap-1">
        <h2 className="text-lg">{Copy.templatesHeading}</h2>
        <p className="text-sm text-muted-foreground">{Copy.templatesHint}</p>
      </div>
      <ul className="grid auto-rows-fr gap-3 sm:grid-cols-3">
        {Object.values(PlaybookTemplate).map((template) => (
          <li
            key={template}
            className="grid h-full content-between gap-3 rounded-2xl bg-card p-4 shadow-card"
          >
            <span className="grid gap-1">
              <span className="font-semibold">{Copy.templates[template].label}</span>
              <span className="text-sm text-muted-foreground">
                {Copy.templates[template].body} ·{' '}
                {Copy.stepCount(templateSteps(template, group).length)}
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              aria-label={`${Copy.useTemplate}: ${Copy.templates[template].label}`}
              onClick={() => {
                onPick(template);
              }}
            >
              {Copy.useTemplate}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How the assistant will follow it: the steps that are on, in order, as one numbered line. */
export function PlaybookPreview({ texts }: Readonly<{ texts: string[] }>) {
  return (
    <section className="grid gap-3" aria-live="polite">
      <div className="grid gap-1">
        <h2 className="text-lg">{Copy.previewHeading}</h2>
        <p className="text-sm text-muted-foreground">{Copy.previewHint}</p>
      </div>
      {texts.length === 0 ? (
        <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
          {Copy.previewEmpty}
        </p>
      ) : (
        <ol className="grid gap-2 rounded-xl bg-muted/50 p-4">
          {texts.map((text, index) => (
            <li key={`${String(index)}-${text}`} className="flex gap-3 text-sm">
              <span className="font-semibold text-jade-ink tabular-nums">{index + 1}.</span>
              <span className="text-pretty">{text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
