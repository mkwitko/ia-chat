import { Route } from '@/routes';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { Note } from '../screens/section';
import { AccountForm } from './account-form';
import { ChargeList } from './charge-list';
import { usePayments } from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';
import { StatusCard } from './status-card';

const BACK = { to: Route.clinic, label: 'Meu consultório' };

/** Meu consultório › Recebimentos (H-210): open the Asaas account, see its status, list charges. */
export function ReceivablesEditor() {
  const payments = usePayments();
  const { data } = payments;
  return (
    <EditorScreen title={Copy.title} intro={Copy.intro} back={BACK}>
      {payments.isPending && <ListSkeleton />}
      {payments.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void payments.refetch()} />
      )}
      {data && !data.enabled && <Note>{Copy.unavailable}</Note>}
      {data?.enabled && !data.status && <AccountForm />}
      {data?.enabled && data.status && (
        <>
          <StatusCard status={data.status} />
          <ChargeList />
        </>
      )}
    </EditorScreen>
  );
}
