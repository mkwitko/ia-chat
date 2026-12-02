import { ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '../screens/progress-bar';
import { GuideCopy } from './guide-copy';
import { guideStore } from './guide-model';
import { WizardCopy as Copy } from './wizard-copy';
import { PAGES, type Page } from './wizard-model';

interface HeaderProps {
  page: Page;
  open: boolean;
  onToggle: () => void;
}

/** The small bar: step, title and progress; the chevron opens it where there is no hover. */
export function GuideHeader({ page, open, onToggle }: Readonly<HeaderProps>) {
  const position = PAGES.indexOf(page) + 1;
  const title = Copy.pages[page].title;
  return (
    <div className="grid gap-2 px-4 py-3 md:px-5">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums">
          {position}/{PAGES.length}
        </span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</p>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-expanded={open}
          aria-label={GuideCopy.label}
          onClick={onToggle}
        >
          <ChevronUp
            className={open ? 'rotate-180 transition-transform' : 'transition-transform'}
            aria-hidden="true"
          />
        </Button>
      </div>
      <ProgressBar value={position} total={PAGES.length} label={title} />
    </div>
  );
}

export function LeaveButton() {
  return (
    <Button
      size="sm"
      variant="ghost"
      className="justify-self-end"
      onClick={() => {
        guideStore.setHidden(true);
      }}
    >
      {Copy.leave}
    </Button>
  );
}
