import { Route } from '@/routes';
import { CardSkeleton } from '@/components/ui/skeleton';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { CommonCopy } from '../setup/setup-copy';
import { useLeadFollowUp, useReviewRequest } from './growth-api';
import { GrowthCopy as Copy } from './growth-copy';
import { LeadFollowUpSection } from './lead-follow-up-section';
import { ReviewRequestSection } from './review-request-section';

/** M-10 and M-12 (spec 11): Mais > Retorno e avaliações. */
export function GrowthScreen() {
  const followUp = useLeadFollowUp();
  const review = useReviewRequest();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
      bare
    >
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {(followUp.isPending || review.isPending) && <CardSkeleton />}
        {(followUp.isError || review.isError) && (
          <LoadError
            message={Copy.loadFailed}
            onRetry={() => {
              void followUp.refetch();
              void review.refetch();
            }}
          />
        )}
        {followUp.data && <LeadFollowUpSection view={followUp.data} />}
        {review.data && <ReviewRequestSection view={review.data} />}
      </div>
    </EditorScreen>
  );
}
