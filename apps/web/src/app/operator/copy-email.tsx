import { Copy as CopyIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { OperatorCopy as Copy } from './operator-copy';

/** H-168: an account e-mail (account data) with a one-tap copy. Never logged or sent anywhere else. */
export function CopyEmail({ email }: Readonly<{ email: string | null }>) {
  if (!email) return <span className="text-xs text-muted-foreground">{Copy.noEmail}</span>;
  return (
    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
      <span className="break-all">{email}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="size-8 shrink-0 p-0"
        aria-label={`${Copy.copy}: ${email}`}
        onClick={() => {
          navigator.clipboard.writeText(email).then(
            () => toast.success(Copy.copied),
            () => notifyError(Copy.copyFailed),
          );
        }}
      >
        <CopyIcon className="size-4" aria-hidden="true" />
      </Button>
    </span>
  );
}
