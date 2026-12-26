import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmThen, questionOf } from '@/components/ui/confirm-dialog';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { Route } from '@/routes';
import { MoreOptions } from '../screens/editor-screen';
import { Note } from '../screens/section';
import { useEraseCustomer, useExportCustomer } from './customers-api';
import { CustomerCopy as Copy } from './customers-copy';

const Status = { forbidden: 403, conflict: 409 } as const;
const TEXT_FILE = 'text/plain;charset=utf-8';

function errorText(error: Error, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === Status.forbidden) return Copy.dataForbidden;
  return error.status === Status.conflict ? Copy.eraseUpcoming : fallback;
}

function saveFile(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: TEXT_FILE }));
  const link = document.createElement('a');
  link.href = url;
  link.download = Copy.downloadFile;
  link.click();
  URL.revokeObjectURL(url);
}

/** LGPD requests (RF-60, RF-61): a copy of the data, or the end of it. */
export function CustomerDataSection({ customerId }: Readonly<{ customerId: string }>) {
  const download = useExportCustomer(customerId);
  const erase = useEraseCustomer(customerId);
  const navigate = useNavigate();
  function onDownload() {
    download.mutate(undefined, {
      onSuccess: ({ text }) => {
        saveFile(text);
      },
      onError: (error) => notifyError(errorText(error, Copy.downloadFailed)),
    });
  }
  function onErase() {
    const question = questionOf(Copy.eraseConfirm);
    confirmThen({ ...question, confirm: Copy.eraseAction, destructive: true }, () => {
      erase.mutate(undefined, {
        onSuccess: () => {
          toast.success(Copy.erased);
          Promise.resolve(navigate(Route.customers, { replace: true })).catch(() => undefined);
        },
        onError: (error) => notifyError(errorText(error, Copy.eraseFailed)),
      });
    });
  }
  return (
    <div className="px-4 pt-4 md:px-0">
      <MoreOptions flush label={Copy.dataLabel}>
        <Note>{Copy.dataNote}</Note>
        <div className="flex flex-wrap gap-2 px-4 md:px-0">
          <Button variant="outline" pending={download.isPending} onClick={onDownload}>
            {Copy.download}
          </Button>
          <Button variant="outline" pending={erase.isPending} onClick={onErase}>
            {Copy.erase}
          </Button>
        </div>
      </MoreOptions>
    </div>
  );
}
