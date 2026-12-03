import type { ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';
import { PageBootSkeleton } from '../shell/boot-skeleton';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import type { Question } from '../assistant/anamnesis-api';
import { PublicAnamnesisCopy as Copy } from './anamnesis-copy';
import { AnamnesisSteps } from './anamnesis-steps';

// H-81: /anamnese#<token>, the client's questionnaire, without login. The token stays in the
// fragment (never sent to a server in the page request) and goes to the API in the body.

const VIEW = '/api/anamnesis/view';
const ANSWERS = '/api/anamnesis/answers';
const POST = 'POST';
const OPEN = 'open';
const HASH = /^#/;
const GONE = 410;

interface View {
  business: string;
  questions: Question[];
  state: string;
}

export type Answers = (string | null)[];

const tokenOfPage = () => window.location.hash.replace(HASH, '');

export function AnamnesisPage() {
  const token = tokenOfPage();
  const view = useQuery({
    queryKey: [VIEW, token],
    queryFn: () => api<View>(VIEW, { method: POST, body: { token } }),
    retry: false,
    staleTime: Infinity,
  });
  const send = useMutation({
    mutationFn: (answers: Answers) =>
      api<unknown>(ANSWERS, { method: POST, body: { token, answers } }),
  });
  if (view.isPending) return <PageBootSkeleton />;
  if (view.isError) return <Frame title={Copy.invalidTitle} message={Copy.invalid} />;
  const { business, questions, state } = view.data;
  if (state !== OPEN) return <Frame title={Copy.closedTitle} message={Copy.closed} />;
  if (send.isSuccess) {
    const declined = send.variables.every((answer) => answer === null);
    return <Frame title={Copy.doneTitle} message={declined ? Copy.declined : Copy.done} />;
  }
  const closed = send.error instanceof ApiError && send.error.status === GONE;
  if (closed) return <Frame title={Copy.closedTitle} message={Copy.closed} />;
  return (
    <Frame title={business}>
      <AnamnesisSteps
        business={business}
        questions={questions}
        pending={send.isPending}
        failed={send.isError}
        onSend={(answers) => {
          send.mutate(answers);
        }}
      />
    </Frame>
  );
}

/** A plain card: the client's page carries the practice, not our product brand. */
function Frame({
  title,
  message,
  children,
}: Readonly<{ title: string; message?: string; children?: ReactNode }>) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-6 px-4 py-10">
      <div className="grid gap-5 rounded-3xl bg-card p-5 shadow-card sm:p-8">
        <div className="grid justify-items-center gap-3 text-center">
          <EmptyArtDrawing art={EmptyArt.clipboard} />
          <p className="text-sm font-semibold text-muted-foreground">{Copy.title}</p>
          <h1 className="text-xl text-balance">{title}</h1>
        </div>
        {message && <p className="text-center text-pretty">{message}</p>}
        {children}
      </div>
    </main>
  );
}
