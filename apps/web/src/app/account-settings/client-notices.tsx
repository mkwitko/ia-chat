import { CalendarCheck, RotateCcw, Star, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import type { FeatureState } from '../features/features-api';
import { useLeadFollowUp, useReviewRequest } from '../growth/growth-api';
import { GrowthCopy } from '../growth/growth-copy';
import { MessagePreview, NoticeCard } from './notice-card';
import { NotificationsCopy as Copy } from './notifications-copy';

/** RF-46: the confirmation always goes out; shown with the text the patient reads. */
export function ConfirmationCard({ text, index }: Readonly<{ text: string; index: number }>) {
  return (
    <NoticeCard
      icon={CalendarCheck}
      title={Copy.confirmation.heading}
      body={Copy.confirmation.body}
      index={index}
    >
      <StatePill on label={Copy.confirmation.always} />
      <MessagePreview label={Copy.reminders.example} text={text} />
    </NoticeCard>
  );
}

function StatePill({ on, label }: Readonly<{ on: boolean; label: string }>) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-1 text-xs font-medium',
        on ? 'bg-jade-soft text-jade-ink' : 'bg-muted text-muted-foreground',
      )}
    >
      <span className={cn('size-1.5 rounded-full', on ? 'bg-jade' : 'bg-line-strong')} />
      {label}
    </span>
  );
}

interface AutomaticProps {
  icon: LucideIcon;
  title: string;
  body: string;
  feature: FeatureState | undefined;
  index: number;
}

/** M-10 and M-12 live in Mensagens automáticas; here only their state and the way there. */
function AutomaticCard({ icon, title, body, feature, index }: Readonly<AutomaticProps>) {
  return (
    <NoticeCard icon={icon} title={title} body={body} index={index}>
      {feature && (
        <StatePill
          on={feature.enabled}
          label={feature.enabled ? Copy.automatic.on : Copy.automatic.off}
        />
      )}
      <Button asChild variant="outline" className="justify-self-start">
        <Link to={Route.growth}>{Copy.automatic.configure}</Link>
      </Button>
    </NoticeCard>
  );
}

export function FollowUpCard({ index }: Readonly<{ index: number }>) {
  const followUp = useLeadFollowUp();
  return (
    <AutomaticCard
      icon={RotateCcw}
      title={GrowthCopy.followUp.heading}
      body={Copy.automatic.followUp}
      feature={followUp.data?.feature}
      index={index}
    />
  );
}

export function ReviewCard({ index }: Readonly<{ index: number }>) {
  const review = useReviewRequest();
  return (
    <AutomaticCard
      icon={Star}
      title={GrowthCopy.review.heading}
      body={Copy.automatic.review}
      feature={review.data?.feature}
      index={index}
    />
  );
}
