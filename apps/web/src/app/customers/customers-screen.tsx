import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { FeatureKey, useFeatureOn } from '../features/features-api';
import { ReactivationCopy } from '../reactivation/reactivation-copy';
import { useLocation } from 'react-router';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EmptyState, GhostRows, IconEmptyState } from '../screens/empty-state';
import { EmptyArt } from '../screens/empty-art';
import { CardList } from '../screens/section';
import { RiseItem } from '../screens/rise';
import { Screen } from '../screens/screen';
import { HelpArticle } from '../screens/screen-help';
import { CustomerFilters } from './customer-filters';
import { CustomerRow } from './customer-row';
import { useCustomerTags, useCustomers, type CustomerFilter } from './customers-api';
import { CustomersCopy as Copy } from './customers-copy';
import { Stage } from './customers-types';
import { useDebounced } from './use-debounced';

const SEARCH_DELAY_MS = 300;
const ALL = null;

/** Spec 10, "Clientes": every contact with its automatic status. */
export function CustomersScreen() {
  const [text, setText] = useState('');
  const [stage, setStage] = useState<Stage | null>(ALL);
  const [tag, setTag] = useState<string | null>(ALL);
  const crmOn = useFeatureOn(FeatureKey.crm);
  const tags = useCustomerTags(crmOn).data ?? [];
  const query = useDebounced(text.trim(), SEARCH_DELAY_MS);
  // "/" from another screen lands here with the search ready to type in.
  const reactivationOn = useFeatureOn(FeatureKey.reactivation);
  const focusSearch = Boolean(
    (useLocation().state as { focusSearch?: boolean } | null)?.focusSearch,
  );
  return (
    <Screen
      title={Copy.title}
      help={HelpArticle.customers}
      hint={Copy.hint}
      action={
        reactivationOn ? (
          <Button asChild variant="outline">
            <Link to={Route.reactivation}>{ReactivationCopy.title}</Link>
          </Button>
        ) : undefined
      }
    >
      <CustomerFilters
        text={text}
        onText={setText}
        autoFocus={focusSearch}
        stage={stage}
        onStage={setStage}
        tags={crmOn ? tags : []}
        tag={tag}
        onTag={setTag}
      />
      <Results filter={{ q: query, stage, tag: crmOn ? tag : null }} />
    </Screen>
  );
}

function Results({ filter }: Readonly<{ filter: CustomerFilter }>) {
  const customers = useCustomers(filter);
  const filtered = Boolean(filter.q) || filter.stage !== ALL || filter.tag !== ALL;
  if (customers.isPending) return <ListSkeleton avatar={false} />;
  if (customers.isError)
    return <LoadError message={Copy.loadFailed} onRetry={() => void customers.refetch()} />;
  if (customers.data.length === 0)
    return filtered ? (
      <IconEmptyState icon={SearchX} title={Copy.emptyFilter} />
    ) : (
      <EmptyState
        {...Copy.empty}
        art={EmptyArt.customers}
        preview={<GhostRows rows={4} withAvatar={false} />}
      />
    );
  return (
    <CardList>
      {customers.data.map((customer, index) => (
        <RiseItem key={customer.id} index={index}>
          <CustomerRow customer={customer} />
        </RiseItem>
      ))}
    </CardList>
  );
}
