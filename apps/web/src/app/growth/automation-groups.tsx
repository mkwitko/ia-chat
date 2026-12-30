import { Collapse } from '@/components/ui/collapse';
import { RiseBlock } from '../screens/rise';
import { MoreItemLink } from '../screens/more-item-link';
import { editHere } from './auto-card-text';
import { AutomationCopy as Copy } from './automation-copy';
import { Automation, OwnSwitch, type AutomationCard } from './automation-model';
import { GroupKey, type AutomationHub } from './automation-hub';
import { AutomationRow } from './automation-row';
import { CardSwitch } from './card-switch';
import { EditTarget } from './edit-target';

/** H-293: the messages in the order the client gets them, one card per moment. */
export function AutomationGroups({ hub }: Readonly<{ hub: AutomationHub }>) {
  return (
    <div className="grid gap-6">
      <div className="grid gap-6">
        {hub.groups.map(({ key, cards }, index) => (
          <RiseBlock key={key} index={index}>
            <section aria-label={Copy.groups[key]} className="grid gap-3">
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4">
                <h2 className="text-lg">{Copy.groups[key]}</h2>
                {key === GroupKey.before && <RemindersSwitch on={hub.remindersOn} />}
              </div>
              <Rows cards={cards} reminders={key === GroupKey.before} />
            </section>
          </RiseBlock>
        ))}
      </div>
      <Locked cards={hub.locked} />
      <p className="text-sm text-muted-foreground">{Copy.rules}</p>
    </div>
  );
}

/** One switch for every reminder. */
function RemindersSwitch({ on }: Readonly<{ on: boolean }>) {
  const { toggle } = Copy.reminders;
  return <CardSwitch target={OwnSwitch.reminders} on={on} title={toggle} words={Copy.reminders} />;
}

const LIST = 'divide-y overflow-hidden rounded-2xl bg-card shadow-card';

function Rows({
  cards,
  reminders = false,
}: Readonly<{ cards: AutomationCard[]; reminders?: boolean }>) {
  const { none, choose, chooseHint } = Copy.reminders;
  const chosen = cards.some((card) => card.key === Automation.reminder);
  return (
    <ul className={LIST}>
      {reminders && !chosen && <li className="p-4 text-sm font-medium">{none}</li>}
      {cards.map((card) => (
        <AutomationRow key={card.key} card={card} />
      ))}
      {reminders && (
        <li>
          <MoreItemLink
            row={{ label: choose, hint: chooseHint, to: editHere(EditTarget.reminders) }}
          />
        </li>
      )}
    </ul>
  );
}

function Locked({ cards }: Readonly<{ cards: AutomationCard[] }>) {
  if (cards.length === 0) return null;
  return (
    <Collapse
      className="rounded-2xl border border-line-strong bg-card"
      summaryClassName="min-h-14 px-4 font-medium"
      summary={Copy.locked(cards.length)}
    >
      <div className="border-t">
        <Rows cards={cards} />
      </div>
    </Collapse>
  );
}
