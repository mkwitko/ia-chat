import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { MessagePreview } from '../account-settings/notice-card';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { AutoMessageCopy as Copy } from './auto-message-copy';
import { useAutoMessages, type AutoMessageView } from './auto-messages-api';
import { GrowthCopy } from './growth-copy';

const LABELS: Record<string, string> = Copy.labels;
const WHEN: Record<string, string> = Copy.after24.when;

/** H-212: read-only list of the approved templates that go out after the 24 h window. */
export function After24hScreen() {
  const query = useAutoMessages();
  return (
    <EditorScreen
      title={Copy.after24.title}
      intro={Copy.after24.intro}
      back={{ to: Route.growth, label: Copy.editor.back }}
      bare
    >
      {query.isPending && <CardSkeleton />}
      {query.isError && (
        <LoadError message={GrowthCopy.loadFailed} onRetry={() => void query.refetch()} />
      )}
      {query.data && (
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {query.data.messages.map((message) => (
            <Template key={message.kind} message={message} />
          ))}
        </ul>
      )}
    </EditorScreen>
  );
}

function Template({ message }: Readonly<{ message: AutoMessageView }>) {
  const { outsideText, buttons } = message;
  return (
    <li className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card">
      <h3 className="text-sm font-semibold">{LABELS[message.kind]}</h3>
      <p className="text-sm text-muted-foreground">{WHEN[message.kind]}</p>
      {outsideText && <MessagePreview label={Copy.after24.example} text={outsideText} />}
      {outsideText && buttons && (
        <>
          <ul className="flex flex-wrap gap-2">
            {buttons.map((title) => (
              <li key={title}>
                <Button type="button" variant="outline" className="rounded-full" tabIndex={-1}>
                  {title}
                </Button>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{Copy.after24.buttonsNote(buttons)}</p>
        </>
      )}
    </li>
  );
}
