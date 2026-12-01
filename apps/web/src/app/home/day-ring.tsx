import { cn } from '@/lib/utils';
import { timeLabel } from '../agenda/agenda-dates';
import { DayPhase, type DayRing as Model } from './day-ring-model';
import { HomeCopy } from './home-copy';

const Copy = HomeCopy.stats;
const SIZE = 68;
const STROKE = 5;
const HALF = 0.5;
const CENTER = SIZE * HALF;
const RADIUS = (SIZE - STROKE) * HALF;
const MARK_RADIUS = 3.5;
const TICK = 6;
const DOUBLE = 2;
const TURN = DOUBLE * Math.PI;
const QUARTER = Math.PI * HALF;
const CIRCUMFERENCE = TURN * RADIUS;
const START_DEGREES = -90;
const MARK_STROKE = 1.5;
const TICK_STROKE = 2;
const CIRCLE = { cx: CENTER, cy: CENTER, r: RADIUS, fill: 'none', strokeWidth: STROKE };

/** A point on the ring, `share` of the way round clockwise from twelve o'clock. */
const pointAt = (share: number, radius = RADIUS) => {
  const angle = share * TURN - QUARTER;
  return { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
};

/** Início's day ring: the span of the day, a dot per appointment, the arc and a tick at now. */
export function DayRing({ ring, timezone }: Readonly<{ ring: Model; timezone: string }>) {
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: SIZE }}>
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${String(SIZE)} ${String(SIZE)}`}
        aria-hidden="true"
      >
        <circle {...CIRCLE} className="stroke-muted" />
        {ring.progress > 0 && <Elapsed progress={ring.progress} />}
        {ring.marks.map((mark) => (
          <Mark key={mark.at} at={mark.at} past={mark.past} />
        ))}
        {ring.phase === DayPhase.running && <NowTick progress={ring.progress} />}
      </svg>
      <span className="absolute max-w-12 text-center text-xs leading-tight font-semibold tabular-nums">
        {ring.next ? (
          <>
            <span className="sr-only">{Copy.nextAt}</span>
            {timeLabel(ring.next, timezone)}
          </>
        ) : (
          Copy.ringCenter[ring.phase]
        )}
      </span>
    </span>
  );
}

function Elapsed({ progress }: Readonly<{ progress: number }>) {
  return (
    <circle
      {...CIRCLE}
      strokeLinecap="round"
      strokeDasharray={`${String(CIRCUMFERENCE * progress)} ${String(CIRCUMFERENCE)}`}
      transform={`rotate(${String(START_DEGREES)} ${String(CENTER)} ${String(CENTER)})`}
      className="stroke-line-strong"
    />
  );
}

/** An appointment: filled once it has started, hollow while it is ahead. */
function Mark({ at, past }: Readonly<{ at: number; past: boolean }>) {
  const point = pointAt(at);
  return (
    <circle
      cx={point.x}
      cy={point.y}
      r={MARK_RADIUS}
      strokeWidth={MARK_STROKE}
      className={cn('stroke-foreground', past ? 'fill-foreground' : 'fill-card')}
    />
  );
}

function NowTick({ progress }: Readonly<{ progress: number }>) {
  const inner = pointAt(progress, RADIUS - TICK);
  const outer = pointAt(progress, RADIUS + TICK * HALF);
  return (
    <line
      x1={inner.x}
      y1={inner.y}
      x2={outer.x}
      y2={outer.y}
      strokeWidth={TICK_STROKE}
      strokeLinecap="round"
      className="stroke-foreground"
    />
  );
}
