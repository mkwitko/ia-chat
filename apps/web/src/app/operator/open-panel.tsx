import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { enterActAs } from '@/lib/act-as';
import { Route } from '@/routes';
import { tenantPath } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

/**
 * H-209 (21/12/2026): opens the client's panel in this tab, exactly as its owner sees it. No grant
 * or reason; the opening is one audit row (`operator.tenant_read`), and failing to write it does
 * not stop the debug view.
 */
export function OpenClientPanel({
  tenantId,
  name,
  size = 'sm',
}: Readonly<{ tenantId: string; name: string; size?: 'sm' | 'default' }>) {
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
            enterActAs({ tenantId, name }, Route.home);
          });
      }}
    >
      {opening ? Copy.opening : Copy.openPanel}
    </Button>
  );
}
