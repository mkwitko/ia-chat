import { DocumentForm } from '../billing/document-form';
import { ActivationStep } from './activation-step';
import { LiveTest } from './live-test';
import { useRefreshOnboarding, type OnboardingView } from './onboarding-api';
import { Templates } from './templates-card';
import { Page } from './wizard-model';

/**
 * What a step needs that its real page does not have: the CPF/CNPJ field, the area's examples next to Serviços, the
 * phone shortcut and notifications before switching on, the "mande um alô" test on Conversas.
 */
export function GuideExtra({ page, view }: Readonly<{ page: Page; view: OnboardingView }>) {
  const refresh = useRefreshOnboarding();
  if (page === Page.document && !view.documentSet) return <DocumentForm onSaved={refresh} />;
  if (page === Page.services && view.specialty)
    return <Templates pricesForbidden={view.pricesForbidden} />;
  if (page === Page.activation) return <ActivationStep view={view} />;
  if (page === Page.liveTest) return <LiveTest />;
  return null;
}
