import { PageBootSkeleton } from '../shell/boot-skeleton';
import { PublicBookingCopy as Copy } from './booking-copy';
import { BookingFlow } from './booking-flow';
import { Done, Frame } from './booking-frame';
import { LinkState, tokenOfPage, useLinkView } from './booking-link-api';

// H-83: /agendar#<token>, the client's personal booking page, without login. The token stays
// in the fragment (never sent in the page request) and goes to the API in the body.

export function BookingPage() {
  const token = tokenOfPage();
  const view = useLinkView(token);
  if (view.isPending) return <PageBootSkeleton />;
  if (view.isError) return <Frame title={Copy.invalidTitle} message={Copy.invalid} />;
  const { booked, state, timezone, whatsapp } = view.data;
  if (booked)
    return (
      <Done title={Copy.bookedTitle} booked={booked} timezone={timezone} whatsapp={whatsapp}>
        {Copy.rebook}
      </Done>
    );
  if (state !== LinkState.open) return <Frame title={Copy.closedTitle} message={Copy.closed} />;
  return (
    <Frame title={view.data.business}>
      <BookingFlow token={token} view={view.data} />
    </Frame>
  );
}
