// Google Calendar's event colours by `colorId` (the palette its API documents under
// colors.get, "event"), so a block here has the colour the professional gave it there.
const EVENT_COLORS: Readonly<Record<string, string>> = {
  '1': '#7986cb',
  '2': '#33b679',
  '3': '#8e24aa',
  '4': '#e67c73',
  '5': '#f6bf26',
  '6': '#f4511e',
  '7': '#039be5',
  '8': '#616161',
  '9': '#3f51b5',
  '10': '#0b8043',
  '11': '#d50000',
};
/** Google's default blue, for events that keep the calendar's colour. */
const DEFAULT_COLOR = '#039be5';
const TINT = '22%';

/** A soft tint of the event's colour and a solid edge in it, readable in light and dark. */
export function eventColorStyle(colorId: string | null | undefined) {
  const color = (colorId ? EVENT_COLORS[colorId] : undefined) ?? DEFAULT_COLOR;
  return {
    backgroundColor: `color-mix(in oklch, ${color} ${TINT}, var(--surface))`,
    borderLeftColor: color,
  };
}
