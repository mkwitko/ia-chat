import { MessageCircle, UserX } from 'lucide-react';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Link, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { conversationPath, Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { RiseBlock } from '../screens/rise';
import { IconEmptyState } from '../screens/empty-state';
import { MoreOptions } from '../screens/editor-screen';
import { Screen } from '../screens/screen';
import { Note } from '../screens/section';
import { AppointmentsSection } from './customer-appointments';
import { ConsentSection } from './customer-consent';
import { FeatureKey, useFeatureOn } from '../features/features-api';
import { CrmSections } from './customer-crm';
import { PackagesSection } from './customer-packages';
import { PreferencesSection } from './customer-preferences';
import { SaidFactsSection } from './customer-said-facts';
import { ReadingsSection } from './customer-readings';
import { ExamsSection } from './customer-exams';
import { AnamnesisSection } from './customer-anamnesis';
import { CustomerDataSection } from './customer-data';
import { CustomerFacts } from './customer-facts-card';
import { formatPhone } from '@/lib/phone';
import { customerName, initialsOf } from './customer-format';
import { EmailSection } from './customer-email';
import { OriginSection } from './customer-origin';
import { StageSection } from './customer-stage';
import { useCustomer } from './customers-api';
import { CustomerCopy as Copy } from './customers-copy';
import type { CustomerDetail } from './customers-types';
import { StageBadge } from './stage-badge';
import { BookingLinkButton } from './booking-link-button';
import { ChargeButton } from '../receivables/charge-button';

const NOT_FOUND = 404;

const preferencesKey = ({ preferences }: CustomerDetail) =>
  `${preferences.preferredPeriod ?? ''}:${preferences.preferredWeekdays.join()}`;

/** Spec 10, "Cliente": origin, appointments, packages, consent and status of one person. */
export function CustomerScreen() {
  const { id = '' } = useParams();
  const customer = useCustomer(id);
  const missing = customer.error instanceof ApiError && customer.error.status === NOT_FOUND;
  return (
    <Screen
      back={{ to: Route.customers, label: Copy.back }}
      title={customer.data ? customerName(customer.data) : Copy.back}
    >
      {customer.isPending && <CardSkeleton />}
      {missing && <IconEmptyState icon={UserX} title={Copy.notFound} />}
      {customer.isError && !missing && (
        <LoadError message={Copy.loadFailed} onRetry={() => void customer.refetch()} />
      )}
      {customer.data && <Content customer={customer.data} />}
    </Screen>
  );
}

function Content({ customer }: Readonly<{ customer: CustomerDetail }>) {
  const packagesOn = useFeatureOn(FeatureKey.packageBalance);
  const crmOn = useFeatureOn(FeatureKey.crm);
  return (
    <RiseBlock className="grid pb-10">
      <div className="grid content-start">
        <CustomerHeader customer={customer} />
        <CustomerFacts customer={customer} />
      </div>
      <div className="grid content-start">
        <EmailSection customer={customer} />
        <AppointmentsSection appointments={customer.appointments} />
        {/* Keyed: a preference confirmed below (H-127) reloads the form with it. */}
        <PreferencesSection key={preferencesKey(customer)} customer={customer} />
        <SaidFactsSection customerId={customer.id} />
        {packagesOn && <PackagesSection customerId={customer.id} />}
        {crmOn && <CrmSections customer={customer} />}
      </div>
      <div className="px-4 pt-8 md:px-0">
        <MoreOptions flush label={Copy.filesLabel}>
          <ReadingsSection customerId={customer.id} />
          <ExamsSection customerId={customer.id} />
          <AnamnesisSection customerId={customer.id} />
        </MoreOptions>
      </div>
      <div className="px-4 pt-4 md:px-0">
        <MoreOptions flush label={Copy.moreLabel}>
          <Note>{Copy.autoStatus}</Note>
          <OriginSection customer={customer} />
          <ConsentSection customer={customer} />
          <StageSection customerId={customer.id} stage={customer.stage} entries={customer.stages} />
        </MoreOptions>
      </div>
      <CustomerDataSection customerId={customer.id} />
    </RiseBlock>
  );
}

function CustomerHeader({ customer }: Readonly<{ customer: CustomerDetail }>) {
  return (
    <div className="mx-4 flex flex-wrap items-center gap-4 rounded-2xl bg-card p-5 shadow-card md:mx-0 md:p-6">
      <span
        aria-hidden="true"
        className="grid size-14 shrink-0 place-items-center rounded-2xl bg-jade-soft text-lg font-semibold text-jade-ink"
      >
        {initialsOf(customerName(customer))}
      </span>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {customer.phone && <span className="tabular-nums">{formatPhone(customer.phone)}</span>}
          <StageBadge stage={customer.stage} />
        </p>
        {customer.tags.length > 0 && (
          <p className="text-sm text-muted-foreground">{customer.tags.join(' · ')}</p>
        )}
      </div>
      <BookingLinkButton contactId={customer.id} className="w-full sm:w-fit" />
      <ChargeButton contactId={customer.id} className="w-full sm:w-fit" />
      {customer.conversationId && (
        <Button asChild className="w-full sm:w-fit">
          <Link to={conversationPath(customer.conversationId)}>
            <MessageCircle aria-hidden="true" />
            {Copy.openConversation}
          </Link>
        </Button>
      )}
    </div>
  );
}
