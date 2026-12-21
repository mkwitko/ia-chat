import { toast } from 'sonner';
import { ReceivablesCopy as Copy } from './receivables-copy';

/** Copies the ready text with the Asaas link; if the browser refuses, shows the link to copy. */
export async function copyChargeMessage(charge: {
  description: string;
  invoiceUrl: string;
}): Promise<void> {
  try {
    await navigator.clipboard.writeText(Copy.message(charge.description, charge.invoiceUrl));
    toast.success(Copy.copied);
  } catch {
    toast(Copy.copyFailed, { description: charge.invoiceUrl, duration: Infinity });
  }
}
