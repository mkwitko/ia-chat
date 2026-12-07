import { Lock } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { EditorScreen } from '../screens/editor-screen';
import { CommonCopy } from '../setup/setup-copy';
import { Bubble } from './chat';
import { EXAMPLE_CHATS } from './simulator-examples';
import { SimulatorCopy as Copy } from './simulator-copy';

/** H-114: before the setup fee's first installment the simulator is closed; examples stay. */
export function SimulatorLocked() {
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
      bare
    >
      <div className="grid gap-5">
        <div className="grid justify-items-center gap-3 rounded-2xl bg-card p-6 text-center shadow-card">
          <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
            <Lock className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold">{Copy.lockedTitle}</h2>
          <p className="max-w-md text-pretty text-muted-foreground">{Copy.lockedBody}</p>
          <Button asChild>
            <Link to={Route.billing}>{Copy.lockedAction}</Link>
          </Button>
        </div>
        <Examples />
      </div>
    </EditorScreen>
  );
}

function Examples() {
  return (
    <section aria-labelledby="simulator-examples" className="grid gap-3">
      <div>
        <h2 id="simulator-examples" className="text-lg font-semibold">
          {Copy.examplesTitle}
        </h2>
        <p className="text-sm text-muted-foreground">{Copy.examplesNote}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {EXAMPLE_CHATS.map((chat) => (
          <article
            key={chat.title}
            className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card"
          >
            <h3 className="font-medium">{chat.title}</h3>
            {chat.lines.map((line) => (
              <Bubble key={line.text} line={line} />
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}
