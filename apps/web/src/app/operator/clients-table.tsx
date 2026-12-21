import { Button } from '@/components/ui/button';
import { ChannelCell, FactCells } from './client-cells';
import { CopyEmail } from './copy-email';
import { OpenClientPanel } from './open-panel';
import { planUntil } from './plan-label';
import type { ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

interface Props {
  rows: ClientRow[];
  onRequest: (row: ClientRow) => void;
}

/** Clients with the operational numbers the operator needs to debug (H-209). */
export function ClientsTable({ rows, onRequest }: Readonly<Props>) {
  return (
    <div className="overflow-x-auto rounded-xl bg-card shadow-card">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="border-b text-muted-foreground">
          <tr>
            {Copy.columns.map((header) => (
              <th key={header} scope="col" className="px-3 py-2 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <ClientLine key={row.id} row={row} onRequest={onRequest} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClientLine({
  row,
  onRequest,
}: Readonly<{ row: ClientRow; onRequest: Props['onRequest'] }>) {
  return (
    <tr>
      <IdentityCells row={row} />
      <ChannelCell row={row} />
      <FactCells row={row} />
      <td className="px-3 py-2 align-top">
        <div className="flex gap-2">
          <OpenClientPanel tenantId={row.id} name={row.name} />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onRequest(row);
            }}
          >
            {Copy.request}
          </Button>
        </div>
      </td>
    </tr>
  );
}

/** Who the client is (name, status, owner e-mail) and which plan holds, until when. */
function IdentityCells({ row }: Readonly<{ row: ClientRow }>) {
  return (
    <>
      <th scope="row" className="px-3 py-2 font-medium">
        {row.name}
        <span className="block text-xs font-normal text-muted-foreground">{row.status}</span>
        <CopyEmail email={row.ownerEmail} />
      </th>
      <td className="px-3 py-2">
        {row.plan}
        <span className="block text-xs text-muted-foreground">{planUntil(row.planEndsAt)}</span>
      </td>
    </>
  );
}
