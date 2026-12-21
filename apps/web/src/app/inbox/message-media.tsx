import { withActAs } from '@/lib/act-as';
import { ConversationCopy as Copy } from './inbox-copy';
import { Author, MediaState, type MessageView } from './inbox-api';

// E-10: what the patient sent, in the thread. The file comes from the API's media route
// (a short-lived signed link); the transcript is the message text, shown by the bubble.

const NOTE = 'text-sm text-muted-foreground';

export function MessageMedia({ message }: Readonly<{ message: MessageView }>) {
  const { media } = message;
  if (!media) return null;
  const own = message.author !== Author.patient;
  if (media.state === MediaState.unavailable)
    return <p className={NOTE}>{Copy.mediaUnavailable}</p>;
  if (media.state === MediaState.pending || !media.url)
    return <p className={NOTE}>{Copy.mediaPending}</p>;
  const url = withActAs(media.url);
  if (media.mime.startsWith('audio/'))
    return (
      <audio
        controls
        preload="none"
        src={url}
        aria-label={own ? Copy.audioPlayerOwn : Copy.audioPlayer}
        className="my-1 w-full"
      />
    );
  if (media.mime.startsWith('image/'))
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={own ? Copy.imageAltOwn : Copy.imageAlt}
          loading="lazy"
          className="my-1 max-h-64 rounded-lg"
        />
      </a>
    );
  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-sm underline">
      {Copy.openDocument}
    </a>
  );
}
