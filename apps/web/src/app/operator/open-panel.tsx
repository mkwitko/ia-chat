import { Button } from '@/components/ui/button';
import { enterActAs } from '@/lib/act-as';
import { Route } from '@/routes';
import { ActAsCopy as Copy } from '../shell/act-as-copy';

/** H-209: inside an active grant, opens the client's panel in this tab, on the settings screens. */
export function OpenClientPanel({ tenantId, name }: Readonly<{ tenantId: string; name: string }>) {
  return (
    <div className="grid gap-1">
      <Button
        type="button"
        className="w-fit"
        onClick={() => {
          enterActAs({ tenantId, name }, Route.clinic);
        }}
      >
        {Copy.open}
      </Button>
      <p className="text-sm text-muted-foreground">{Copy.openHint}</p>
    </div>
  );
}
