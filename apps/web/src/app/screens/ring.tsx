import type { ReactNode } from 'react';

const HALVES = 2;
const START_ANGLE = -90;

interface RingProps {
  /** 0 to 1: the part drawn in `fill` over the `track`. */
  share: number;
  size: number;
  stroke: number;
  /** Stroke classes (`stroke-*`) of the track and of the drawn part. */
  track: string;
  fill: string;
  /** Centred over the ring (a number); the ring itself is decorative. */
  children?: ReactNode;
}

/** The panel's one chart shape (Início's day ring, Resultados' who-answered ring), plain SVG. */
export function Ring({ share, size, stroke, track, fill, children }: Readonly<RingProps>) {
  const center = size / HALVES;
  const radius = (size - stroke) / HALVES;
  const circumference = HALVES * Math.PI * radius;
  const circle = { cx: center, cy: center, r: radius, fill: 'none', strokeWidth: stroke };
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${String(size)} ${String(size)}`}
        aria-hidden="true"
      >
        <circle {...circle} className={track} />
        <circle
          {...circle}
          strokeLinecap="round"
          strokeDasharray={`${String(circumference * share)} ${String(circumference)}`}
          transform={`rotate(${String(START_ANGLE)} ${String(center)} ${String(center)})`}
          className={fill}
        />
      </svg>
      {children && <span className="absolute">{children}</span>}
    </span>
  );
}
