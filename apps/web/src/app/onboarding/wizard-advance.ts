import { notifyError } from '@/lib/notify';
import { ApiError } from '@/lib/api';
import { onDocumentError } from '../billing/document-form';
import { useSaveDocument } from '../billing/billing-api';
import { notifySaveError } from '../setup/feedback';
import {
  Status,
  StepBlock,
  useRefreshOnboarding,
  useSaveStep,
  type OnboardingView,
} from './onboarding-api';
import { OnboardingCopy } from './onboarding-copy';
import { WizardCopy as Copy } from './wizard-copy';
import { Page, settlesStep, stepOf } from './wizard-model';

const BLOCK_MESSAGE: Readonly<Record<string, string>> = {
  [StepBlock.documentRequired]: OnboardingCopy.documentRequired,
  [StepBlock.whatsappNotConnected]: OnboardingCopy.whatsappRequired,
  [StepBlock.hoursRequired]: OnboardingCopy.hoursRequired,
};

function onSaveError(error: Error) {
  const message = error instanceof ApiError && error.code ? BLOCK_MESSAGE[error.code] : undefined;
  if (message) notifyError(message);
  else notifySaveError(error);
}

const hasText = (value: string) => value.trim().length > 0;

/** "Continuar" stays off until the screen has what it needs (H-22: activation needs the WhatsApp). */
export function isReady(page: Page, view: OnboardingView, document: string): boolean {
  return missingOf(page, view, document) === null;
}

/** What still has to be done on this screen, in words, or null. */
export function missingOf(page: Page, view: OnboardingView, document: string): string | null {
  if (page === Page.area && !view.specialty) return Copy.needArea;
  if (page === Page.document && !(view.documentSet || hasText(document))) return Copy.needDocument;
  if ((page === Page.whatsapp || page === Page.activation) && !view.whatsappConnected)
    return Copy.needWhatsapp;
  // On the real Horários page the save is that page's own button.
  if (page === Page.hours && !view.hoursSet) return OnboardingCopy.hoursRequired;
  return null;
}

interface AdvanceInput {
  page: Page;
  view: OnboardingView;
  onNext: () => void;
}

/** Moves on: screens inside the first step just advance; the others save their step first. */
export function useAdvance({ page, view, onNext }: AdvanceInput) {
  const save = useSaveStep();
  const saveDocument = useSaveDocument();
  const refresh = useRefreshOnboarding();
  const settle = (status: Status) => {
    save.mutate({ step: stepOf(page), status }, { onSuccess: onNext, onError: onSaveError });
  };
  async function documentSaved(document: string): Promise<boolean> {
    if (page !== Page.document || view.documentSet) return true;
    try {
      await saveDocument.mutateAsync(document.trim());
      refresh();
      return true;
    } catch (error) {
      if (error instanceof Error) onDocumentError(error);
      return false;
    }
  }
  const next = async (document: string) => {
    if (!settlesStep(page)) {
      onNext();
      return;
    }
    if (await documentSaved(document)) settle(Status.done);
  };
  // A screen that confirmed with its own button (hours, the found data) is done.
  const finish = () => {
    if (settlesStep(page)) settle(Status.done);
    else onNext();
  };
  // The WhatsApp is the one step the server lets wait; the others just move on.
  const skip = () => {
    if (page === Page.whatsapp) settle(Status.skipped);
    else finish();
  };
  return { next, skip, finish, pending: save.isPending || saveDocument.isPending };
}
