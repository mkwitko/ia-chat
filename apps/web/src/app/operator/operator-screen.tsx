import { useState } from 'react';
import { Navigate } from 'react-router';
import { Route } from '@/routes';
import { ListSkeleton } from '../inbox/query-states';
import { Screen } from '../screens/screen';
import { AccessPanel } from './access-panel';
import { CourtesyPanel } from './courtesy-panel';
import { ClientsTable } from './clients-table';
import { FunnelPanel } from './funnel-panel';
import { InvitesPanel } from './invites-panel';
import { MetaPanel } from './meta-panel';
import { ProblemsPanel } from './problems-panel';
import { useClients, type ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

/** Platform operator area (E-27): the API guard answers 403 to anyone else, who leaves here. */
export function OperatorScreen() {
  const clients = useClients();
  const [selected, setSelected] = useState<ClientRow | null>(null);
  if (clients.isError) return <Navigate to={Route.more} replace />;
  return (
    <Screen back={{ to: Route.more, label: Copy.more }} title={Copy.title}>
      {clients.isPending && <ListSkeleton />}
      {clients.data?.length === 0 && (
        <p className="mx-4 rounded-2xl bg-card p-6 text-center text-sm shadow-card md:mx-0">
          {Copy.empty}
        </p>
      )}
      <div className="grid gap-6 px-4 pb-10 md:px-0">
        <InvitesPanel />
        <ProblemsPanel />
        <MetaPanel />
        <FunnelPanel />
        {clients.data && <ClientsTable rows={clients.data} onRequest={setSelected} />}
        {selected && <CourtesyPanel key={`c-${selected.id}`} client={selected} />}
        {selected && <AccessPanel key={selected.id} client={selected} />}
      </div>
    </Screen>
  );
}
