import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { AccountStatus, useOnboardingUrl } from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';

/** The account's situation in plain words, and the way to send documents while they are missing. */
export function StatusCard({ status }: Readonly<{ status: AccountStatus }>) {
  const onboarding = useOnboardingUrl();
  const needsDocuments = status !== AccountStatus.approved;
  return (
    <div className="grid gap-3 rounded-xl bg-muted/50 p-4">
      <h2 className="text-lg">{Copy.statusTitle}</h2>
      <p className="font-semibold">{Copy.summaryStatus[status]}</p>
      <p className="text-muted-foreground">{Copy.statusHint[status]}</p>
      {needsDocuments && (
        <Button
          className="justify-self-start"
          pending={onboarding.isPending}
          onClick={() => {
            onboarding.mutate(undefined, {
              onSuccess: ({ url }) => {
                if (url) window.open(url, '_blank', 'noopener');
                else toast(Copy.docsNotReady);
              },
              onError: () => {
                notifyError(Copy.loadFailed);
              },
            });
          }}
        >
          {Copy.sendDocuments}
        </Button>
      )}
    </div>
  );
}
