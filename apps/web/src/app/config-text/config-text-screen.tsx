import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { Route } from '@/routes';
import { AccountCopy } from '../account-settings/account-copy';
import { EditorScreen } from '../screens/editor-screen';
import { AreaField } from '../setup/fields';
import {
  useApplyConfig,
  useProposeConfig,
  type NotUnderstood,
  type Proposal,
  type ProposedChange,
} from './config-text-api';
import { ConfigTextCopy as Copy } from './config-text-copy';

const ROWS = 3;
const MAX_LENGTH = 500;

interface SentenceProps {
  text: string;
  onChange: (text: string) => void;
  pending: boolean;
  onSend: () => void;
}

function SentenceForm({ text, onChange, pending, onSend }: Readonly<SentenceProps>) {
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSend();
      }}
    >
      <AreaField
        id="config-text"
        label={Copy.label}
        hint={Copy.examples}
        value={text}
        rows={ROWS}
        maxLength={MAX_LENGTH}
        placeholder={Copy.placeholder}
        onChange={onChange}
      />
      <div>
        <Button type="submit" pending={pending} disabled={text.trim().length === 0}>
          {Copy.send}
        </Button>
      </div>
    </form>
  );
}

/** H-109: the owner says what to change; the panel shows before and after; nothing moves until "Aplicar". */
export function ConfigTextScreen() {
  const [text, setText] = useState('');
  const propose = useProposeConfig();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
    >
      <SentenceForm
        text={text}
        onChange={setText}
        pending={propose.isPending}
        onSend={() => {
          propose.mutate(text.trim());
        }}
      />
      {propose.isError && <p className="text-sm text-danger">{Copy.failed}</p>}
      {propose.data && (
        <ProposalView
          proposal={propose.data}
          onDone={() => {
            setText('');
            propose.reset();
          }}
        />
      )}
    </EditorScreen>
  );
}

function ProposalView({ proposal, onDone }: Readonly<{ proposal: Proposal; onDone: () => void }>) {
  if ('unsupported' in proposal) return <Unsupported info={proposal.unsupported} />;
  return (
    <section className="grid gap-4" aria-labelledby="config-preview">
      <h2 id="config-preview" className="text-lg">
        {Copy.previewHeading}
      </h2>
      <ul className="grid gap-3">
        {proposal.changes.map(({ title, before, after }) => (
          <li key={`${title}-${after}`} className="grid gap-2 rounded-xl bg-muted/50 p-4">
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-muted-foreground">
              {Copy.before}: {before}
            </p>
            <p className="text-sm font-medium">
              {Copy.after}: {after}
            </p>
          </li>
        ))}
      </ul>
      <ApplyActions changes={proposal.changes} onDone={onDone} />
    </section>
  );
}

function ApplyActions({
  changes,
  onDone,
}: Readonly<{ changes: ProposedChange[]; onDone: () => void }>) {
  const apply = useApplyConfig();
  const run = () => {
    apply.mutate(
      changes.map((one) => one.change),
      {
        onSuccess: ({ applied }) => {
          toast.success(Copy.applied(applied));
          onDone();
        },
        onError: () => {
          notifyError(Copy.applyFailed);
        },
      },
    );
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button pending={apply.isPending} onClick={run}>
        {Copy.apply}
      </Button>
      <Button variant="ghost" onClick={onDone}>
        {Copy.discard}
      </Button>
    </div>
  );
}

function Unsupported({ info }: Readonly<{ info: NotUnderstood }>) {
  return (
    <section className="grid gap-3 rounded-xl bg-muted/50 p-4" aria-live="polite">
      <h2 className="text-lg">{Copy.notUnderstoodHeading}</h2>
      <p className="text-sm">{info.message}</p>
      <p className="text-sm font-medium">{Copy.doItByHand}</p>
      <ul className="grid gap-1">
        {info.links.map((link) => (
          <li key={link.to}>
            <Link to={link.to} className="text-sm underline underline-offset-4">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
