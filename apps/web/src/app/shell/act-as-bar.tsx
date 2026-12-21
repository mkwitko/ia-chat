import { Button } from '@/components/ui/button';
import { leaveActAs, type ActAs } from '@/lib/act-as';
import { Route } from '@/routes';
import { ActAsCopy as Copy } from './act-as-copy';

/** H-209: always on screen while the operator is inside a client's panel, with the way out. */
export function ActAsBar({ actAs }: Readonly<{ actAs: ActAs }>) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-3 bg-attention-soft px-4 py-2 text-sm text-foreground"
    >
      <span>{Copy.inside(actAs.name)}</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          leaveActAs(Route.operator);
        }}
      >
        {Copy.leave}
      </Button>
    </div>
  );
}
