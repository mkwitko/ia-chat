import { AnswerView } from '../results/answer-view';
import type { Answered } from '../results/insights-api';
import type { ChatList } from './config-chat-api';

/** H-287, H-289: agenda, conversations and charges, written by the server. */
export function ChatLists({ data }: Readonly<{ data: ChatList[] }>) {
  return (
    <div className="grid gap-4 rounded-2xl bg-card p-4 shadow-card md:p-5">
      {data.map(({ title, lines }) => (
        <section key={title} aria-label={title} className="grid gap-1">
          <h3 className="font-semibold first-letter:uppercase">{title}</h3>
          <ul className="grid gap-1 tabular-nums">
            {lines.map((line, index) => (
              // Two alike are two: the same charge made twice.
              <li key={`${line}-${String(index)}`} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** H-289: the same view as in Resultados, so the words and the numbers are the same. */
export function ChatAnswers({ data }: Readonly<{ data: Answered[] }>) {
  return (
    <div className="grid gap-4 rounded-2xl bg-card p-4 shadow-card md:p-5">
      {data.map(({ answer }) => (
        <AnswerView key={answer.queryId} answer={answer} />
      ))}
    </div>
  );
}
