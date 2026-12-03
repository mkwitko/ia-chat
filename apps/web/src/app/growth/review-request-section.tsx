import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Route } from '@/routes';
import { feedback } from '../setup/feedback';
import { useSaveReviewRequest, type ReviewRequestView } from './growth-api';
import { GrowthCopy, REVIEW_HOUR_OPTIONS } from './growth-copy';
import { FeatureStatus } from '../features/feature-status';

const Copy = GrowthCopy.review;

/** M-12: the delay; the link comes from the business profile; on/off is in Recursos (H-56). */
export function ReviewRequestSection({ view }: Readonly<{ view: ReviewRequestView }>) {
  const save = useSaveReviewRequest();
  const [hours, setHours] = useState(view.delayHours);
  const changed = hours !== view.delayHours;
  return (
    <form
      className="grid content-start gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6"
      aria-labelledby="growth-review"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ delayHours: hours }, feedback);
      }}
    >
      <h2 id="growth-review" className="text-lg">
        {Copy.heading}
      </h2>
      <LinkStatus link={view.reviewLink} />
      <p className="text-sm text-muted-foreground">{Copy.toggleHint}</p>
      <FeatureStatus state={view.feature} />
      <HoursSelect value={hours} onChange={setHours} />
      <Button
        type="submit"
        className="justify-self-start"
        pending={save.isPending}
        disabled={!changed}
      >
        {Copy.save}
      </Button>
    </form>
  );
}

function HoursSelect({
  value,
  onChange,
}: Readonly<{ value: number; onChange: (hours: number) => void }>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="growth-review-hours">{Copy.delayLabel}</Label>
      <select
        id="growth-review-hours"
        className="h-11 w-fit rounded-lg border border-line-strong bg-card px-3 text-base"
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      >
        {REVIEW_HOUR_OPTIONS.map((option) => (
          <option key={option} value={option}>
            {Copy.hours(option)}
          </option>
        ))}
      </select>
    </div>
  );
}

function LinkStatus({ link }: Readonly<{ link: string | null }>) {
  if (!link)
    return (
      <p className="text-sm">
        {Copy.needsLink}{' '}
        <Link to={Route.clinicBusiness} className="font-medium underline underline-offset-4">
          {Copy.addLink}
        </Link>
      </p>
    );
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">{Copy.linkLabel}: </span>
      <span className="break-all">{link}</span>
    </p>
  );
}
