import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Route } from '@/routes';
import { ListSkeleton } from '../inbox/query-states';
import { Screen } from '../screens/screen';
import { ClientDebug } from './client-debug';
import { OperatorSummary } from './operator-summary';
import { ClientHeader } from './client-header';
import { CourtesyPanel } from './courtesy-panel';
import { ClientsTable } from './clients-table';
import { FunnelPanel } from './funnel-panel';
import { InvitesPanel } from './invites-panel';
import { MetaPanel } from './meta-panel';
import { PlanNotices } from './plan-notices';
import { useClients, type ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

/** Query parameter the daily review e-mail uses to open one client. */
const CLIENT_PARAM = 'cliente';

/** Platform operator area (E-27): the API guard answers 403 to anyone else, who leaves here. */
export function OperatorScreen() {
  const clients = useClients();
  const [params] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(params.get(CLIENT_PARAM));
  if (clients.isError) return <Navigate to={Route.home} replace />;
  // Read from the fresh list, so the header and the plan date follow a release at once.
  const selected = clients.data?.find((row) => row.id === selectedId) ?? null;
  return (
    <Screen title={Copy.title}>
      {clients.isPending && <ListSkeleton />}
      {clients.data?.length === 0 && (
        <p className="mx-4 rounded-2xl bg-card p-6 text-center text-sm shadow-card md:mx-0">
          {Copy.empty}
        </p>
      )}
      <div className="grid gap-6 px-4 pb-10 md:px-0">
        {clients.data && <OperatorSummary rows={clients.data} />}
        {clients.data && <PlanNotices rows={clients.data} />}
        {clients.data && <ClientsTable rows={clients.data} onRequest={pick(setSelectedId)} />}
        {selected && <ClientActions key={selected.id} client={selected} />}
        <InvitesPanel />
        <MetaPanel />
        <FunnelPanel />
      </div>
    </Screen>
  );
}

const pick = (set: (id: string) => void) => (row: ClientRow) => {
  set(row.id);
};

function ClientActions({ client }: Readonly<{ client: ClientRow }>) {
  return (
    <div className="grid gap-4">
      <ClientHeader client={client} />
      <CourtesyPanel client={client} />
      <ClientDebug tenantId={client.id} name={client.name} />
    </div>
  );
}
