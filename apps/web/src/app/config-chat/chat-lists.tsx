import type { ChatList } from './config-chat-api';

/** H-287: days of the agenda, written by the server. */
export function ChatLists({ data }: Readonly<{ data: ChatList[] }>) {
  return (
    <div className="grid gap-4 rounded-2xl bg-card p-4 shadow-card md:p-5">
      {data.map(({ title, lines }) => (
        <section key={title} aria-label={title} className="grid gap-1">
          <h3 className="font-semibold first-letter:uppercase">{title}</h3>
          <ul className="grid gap-1 tabular-nums">
            {lines.map((line) => (
              <li key={line} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
