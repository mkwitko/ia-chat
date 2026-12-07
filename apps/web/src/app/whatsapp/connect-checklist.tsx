import { WhatsappCopy as Copy } from './whatsapp-copy';

/** What to have at hand before opening Meta's window, in plain words. */
export function ConnectChecklist() {
  return (
    <div className="grid gap-1.5 rounded-lg bg-muted p-4">
      <p className="text-sm font-semibold">{Copy.bringTitle}</p>
      <ul className="grid list-disc gap-1 pl-5 text-sm">
        {Copy.bring.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
