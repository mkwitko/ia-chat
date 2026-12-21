import { Button } from '@/components/ui/button';
import { useSetQualityReview, type ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

/** H-79: the weekly review costs Neurons, so it is the operator's switch, off by default. */
export function ReviewToggle({ row }: Readonly<{ row: ClientRow }>) {
  const toggle = useSetQualityReview();
  return (
    <Button
      variant={row.qualityReview ? 'default' : 'outline'}
      size="sm"
      aria-pressed={row.qualityReview}
      aria-label={Copy.reviewHint(row.name, row.qualityReview)}
      disabled={toggle.isPending}
      onClick={() => {
        toggle.mutate({ tenantId: row.id, enabled: !row.qualityReview });
      }}
    >
      {Copy.reviewLabel}: {row.qualityReview ? Copy.reviewOn : Copy.reviewOff}
    </Button>
  );
}
