import type { ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { MessagePreview } from '../account-settings/notice-card';
import { PLAN_LABEL } from '../billing/billing-copy';
import { LoadError } from '../inbox/query-states';
import { EditorScreen, SubPages } from '../screens/editor-screen';
import type { MoreRow } from '../screens/more-item-link';
import { After24hPanel } from './after-24h-panel';
import { editText } from './auto-card-text';
import { AutoMessageCopy } from './auto-message-copy';
import { messageOf, previewOf } from './auto-message-model';
import { AutoKind, type AutoMessagesView, type AutoMessageView } from './auto-messages-api';
import { AutomationCopy as Copy } from './automation-copy';
import { automationHub, cardOf } from './automation-hub';
import { ControlKind, type AutomationCard, type HubData } from './automation-model';
import { RowControl } from './automation-row';
import { GrowthCopy } from './growth-copy';
import type { TemplatesView } from './template-api';
import { TemplateCopy } from './template-copy';
import { useHub } from './use-hub';

const Page = Copy.page;

/** H-293: everything about one message: on or off, what the client reads in each case, the rest. */
export function MessageScreen({ messageKey }: Readonly<{ messageKey: string }>) {
  const { data, isError, retry } = useHub();
  const card = data && cardOf(automationHub(data), messageKey);
  // A message no longer listed (its reminder time was taken off): back to the list.
  if (data && !card) return <Navigate to={Route.growth} replace />;
  return (
    <EditorScreen
      title={card?.title ?? GrowthCopy.title}
      back={{ to: Route.growth, label: Copy.back }}
      bare
    >
      {isError && <LoadError message={GrowthCopy.loadFailed} onRetry={retry} />}
      {!data && !isError && <CardSkeleton />}
      {data && card && <Details card={card} data={data} />}
    </EditorScreen>
  );
}

const CARD = 'rounded-2xl bg-card p-5 shadow-card md:p-6';

function Details({ card, data }: Readonly<{ card: AutomationCard; data: HubData }>) {
  const message = messageOf(data.autoMessages, card.key);
  const rows = otherPages(card, data.autoMessages);
  return (
    <div className="grid gap-5">
      <Status card={card} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {message && <Inside message={message} view={data.autoMessages} />}
        <Outside kind={card.key} templates={data.templates} />
      </div>
      {rows.length > 0 && <SubPages rows={rows} />}
    </div>
  );
}

function Status({ card }: Readonly<{ card: AutomationCard }>) {
  const { control } = card;
  return (
    <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
      <div className="grid gap-1">
        <p className="text-base font-medium">{card.when}</p>
        {card.warning && <p className="text-sm font-medium">{card.warning}</p>}
        {card.key === AutoKind.reminderNear && (
          <p className="text-sm text-muted-foreground">{Page.firstOnly}</p>
        )}
        {control.kind === ControlKind.locked && (
          <p className="text-sm text-muted-foreground">
            {Page.seePlan(PLAN_LABEL[control.plan] ?? control.plan)}
          </p>
        )}
      </div>
      {control.kind === ControlKind.locked ? (
        <Button asChild variant="outline">
          <Link to={Route.billing}>{Copy.seePlans}</Link>
        </Button>
      ) : (
        <RowControl control={control} title={card.title} />
      )}
    </div>
  );
}

interface VersionProps {
  title: string;
  hint: string;
  children: ReactNode;
}

function Version({ title, hint, children }: Readonly<VersionProps>) {
  return (
    <section aria-label={title} className={`${CARD} grid content-start gap-4`}>
      <div className="grid gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function Inside({ message, view }: Readonly<{ message: AutoMessageView; view: AutoMessagesView }>) {
  const { kind, buttons } = message;
  return (
    <Version title={Page.inside} hint={Page.insideHint}>
      <MessagePreview label={Page.example} text={previewOf(message, { examples: view.examples })} />
      {buttons && (
        <p className="text-sm text-muted-foreground">{AutoMessageCopy.buttons(buttons)}</p>
      )}
      <Button asChild variant="outline" className="justify-self-start">
        <Link to={editText(kind)}>{AutoMessageCopy.editText}</Link>
      </Button>
    </Version>
  );
}

/** What goes after 24 h: the approved template, nothing, or (QR code) always the own text. */
function Outside({ kind, templates }: Readonly<{ kind: string; templates: TemplatesView }>) {
  const template = templates.messages.find((one) => one.kind === kind);
  if (!templates.available)
    return (
      <Version title={Page.outside} hint={TemplateCopy.noTemplates}>
        {null}
      </Version>
    );
  if (!template)
    return (
      <Version title={Page.outside} hint={Page.notSent}>
        {null}
      </Version>
    );
  return (
    <Version title={Page.outside} hint={Page.outsideHint}>
      <After24hPanel message={template} examples={templates.examples} />
    </Version>
  );
}

/** The texts for some clients and the other settings, each on its own page. */
function otherPages(card: AutomationCard, view: AutoMessagesView): MoreRow[] {
  const message = messageOf(view, card.key);
  const other = message?.returningKind && messageOf(view, message.returningKind);
  const { row, own, same } = AutoMessageCopy.editor.returning;
  const { confirmed, confirmedHint, setup } = Page;
  return [
    ...(other
      ? [{ label: row, hint: other.custom === null ? same : own, to: editText(other.kind) }]
      : []),
    ...(card.key === AutoKind.reminder
      ? [{ label: confirmed, hint: confirmedHint, to: editText(AutoKind.reminderNear) }]
      : []),
    ...(card.setup ? [{ label: setup, hint: card.when, to: card.setup }] : []),
  ];
}
