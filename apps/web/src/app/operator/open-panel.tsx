import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { enterActAs } from '@/lib/act-as';
import { Route } from '@/routes';
import { tenantPath } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

interface OpenClientPanelProps {
  tenantId: string;
  name: string;
  size?: 'sm' | 'default';
  /** The page of the client's panel it opens on. */
  landing?: string;
  label?: string;
}

/**
 * H-209 (21/12/2026): opens the client's panel in this tab, exactly as its owner sees it. No grant
 * or reason; the opening is one audit row (`operator.tenant_read`), and failing to write it does
 * not stop the debug view.
 */
export function OpenClientPanel({
  tenantId,
  name,
  size = 'sm',
  landing = Route.home,
  label = Copy.openPanel,
}: Readonly<OpenClientPanelProps>) {
  const [opening, setOpening] = useState(false);
  return (
    <Button
      type="button"
      size={size}
      disabled={opening}
      onClick={() => {
        setOpening(true);
        void api(tenantPath(tenantId, 'open'), { method: 'POST' })
          .catch(() => null)
          .finally(() => {
            enterActAs({ tenantId, name }, landing);
          });
      }}
    >
      {opening ? Copy.opening : label}
    </Button>
  );
}
