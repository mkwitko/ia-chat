import { ExternalLink, Mail, MessageCircle, Search, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { Input } from '@/components/ui/input';
import { HELP_URL, SUPPORT_FALLBACK_EMAIL } from '@/lib/config';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { CommonCopy } from '../setup/setup-copy';
import { searchHelp } from './help-search';
import { SupportCopy as Copy } from './support-copy';
import { useHelpIndex, useSupport, type Support } from './support-api';
import { emailLink, whatsappLink } from './support-link';

const ARTICLE_PATH = '/ajuda/';
const CARD = 'grid content-start gap-4 rounded-2xl bg-card p-5 shadow-card md:p-6';
const TILE = 'grid size-12 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink';
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/** S-07 (RF-91): help center search first, then a prefilled message to support. */
export function SupportScreen() {
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.more, label: CommonCopy.more }}
      bare
    >
      <div className="grid gap-5">
        {HELP_URL ? <HelpSearch /> : null}
        <Contact />
      </div>
    </EditorScreen>
  );
}

interface HeadingProps {
  icon: LucideIcon;
  title: string;
  hint: string;
}

function CardHeading({ icon: Icon, title, hint }: Readonly<HeadingProps>) {
  return (
    <div className="flex items-center gap-4">
      <span className={TILE}>
        <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="grid gap-0.5">
        <h2 className="text-lg">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

function HelpSearch() {
  const [query, setQuery] = useState('');
  const index = useHelpIndex();
  const results = index.data ? searchHelp(index.data, query) : [];
  return (
    <section className={CARD}>
      <CardHeading icon={Search} title={Copy.searchLabel} hint={Copy.searchHint} />
      <Input
        type="search"
        aria-label={Copy.searchLabel}
        placeholder={Copy.searchPlaceholder}
        className="h-12"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      {index.isError ? <p className="text-sm">{Copy.indexFailed}</p> : null}
      <Results items={results} searched={Boolean(query.trim())} />
      <a
        href={HELP_URL}
        target="_blank"
        rel="noreferrer"
        className={`inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium underline-offset-4 hover:underline ${FOCUS}`}
      >
        {Copy.openCenter}
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </section>
  );
}

function Results({
  items,
  searched,
}: Readonly<{ items: ReturnType<typeof searchHelp>; searched: boolean }>) {
  if (!searched) return null;
  if (items.length === 0)
    return <p className="rounded-xl bg-muted/50 p-4 text-sm">{Copy.noResults}</p>;
  return (
    <ul className="divide-y overflow-hidden rounded-xl bg-muted/50">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={new URL(`${ARTICLE_PATH}${item.id}`, HELP_URL).toString()}
            target="_blank"
            rel="noreferrer"
            className="block px-4 py-3 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <span className="block font-medium">{item.title}</span>
            <span className="block text-sm text-muted-foreground">{item.summary}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Contact() {
  const support = useSupport();
  const { pathname } = useLocation();
  return (
    <section className={CARD}>
      <CardHeading icon={MessageCircle} title={Copy.contactTitle} hint={Copy.contactHint} />
      <p className="text-sm text-muted-foreground">{Copy.contactNote}</p>
      {support.isError ? (
        <LoadError
          message={Copy.loadFailed}
          onRetry={() => {
            void support.refetch();
          }}
        />
      ) : null}
      {support.data ? <Channels support={support.data} page={pathname} /> : null}
    </section>
  );
}

interface ChannelProps {
  href: string;
  icon: LucideIcon;
  label: string;
  hint: string;
  external?: boolean;
}

function Channel({ href, icon: Icon, label, hint, external = false }: Readonly<ChannelProps>) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      className={`flex items-center gap-4 rounded-xl border border-line-strong p-4 hover:bg-muted ${FOCUS}`}
    >
      <span className={TILE}>
        <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="grid gap-0.5">
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </span>
    </a>
  );
}

function Channels({ support, page }: Readonly<{ support: Support; page: string }>) {
  const context = { ...support.context, page };
  const { whatsapp } = support;
  const email = support.email ?? SUPPORT_FALLBACK_EMAIL;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {whatsapp ? (
        <Channel
          external
          href={whatsappLink(whatsapp, context)}
          icon={MessageCircle}
          label={Copy.whatsapp}
          hint={Copy.whatsappHint}
        />
      ) : null}
      <Channel
        href={emailLink(email, context)}
        icon={Mail}
        label={Copy.email}
        hint={Copy.emailHint}
      />
    </div>
  );
}
