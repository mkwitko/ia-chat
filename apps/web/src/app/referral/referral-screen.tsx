import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { Route } from '@/routes';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { AccountCopy } from '../account-settings/account-copy';
import { ReferralCopy as Copy } from './referral-copy';
import { CARD, CreditsCard, DiscountTable, ReferralList, type RewardView } from './referral-reward';

// Mirrors GET /api/growth/referral (the web does not import server code).
const PATH = '/api/growth/referral';

interface ReferralView extends RewardView {
  code: string;
  link: string;
  signups: number;
}
const WHATSAPP_SHARE = 'https://wa.me/?text=';

/** M-11 (spec 11, "Modelo de indicação"): Conta › Indique e ganhe. The owner shares the link. */
export function ReferralScreen() {
  const referral = useQuery({ queryKey: [PATH], queryFn: () => api<ReferralView>(PATH) });
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
      bare
    >
      {referral.isPending && <ListSkeleton />}
      {referral.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void referral.refetch()} />
      )}
      {referral.data && <ReferralBody view={referral.data} />}
    </EditorScreen>
  );
}

function ReferralBody({ view }: Readonly<{ view: ReferralView }>) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <LinkSection view={view} />
      <section className={CARD} aria-labelledby="referral-count">
        <h2 id="referral-count" className="text-lg">
          {Copy.countHeading}
        </h2>
        <p className="text-4xl font-semibold tabular-nums">{view.signups}</p>
        <p className="text-sm text-muted-foreground">{Copy.signups(view.signups)}</p>
      </section>
      <DiscountTable view={view} />
      <ReferralList view={view} />
      <CreditsCard view={view} />
      <section className={`${CARD} lg:col-span-3`} aria-labelledby="referral-how">
        <h2 id="referral-how" className="text-sm font-semibold">
          {Copy.howHeading}
        </h2>
        <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
          {Copy.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{Copy.noMessages}</p>
      </section>
    </div>
  );
}

function LinkSection({ view }: Readonly<{ view: ReferralView }>) {
  const copy = () => {
    navigator.clipboard.writeText(view.link).then(
      () => toast.success(Copy.copied),
      () => notifyError(Copy.copyFailed),
    );
  };
  return (
    <section className={`${CARD} lg:col-span-2`} aria-labelledby="referral-link">
      <h2 id="referral-link" className="text-lg">
        {Copy.linkHeading}
      </h2>
      <Label htmlFor="referral-link-field">{Copy.linkLabel}</Label>
      <Input
        id="referral-link-field"
        readOnly
        value={view.link}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
      />
      <p className="text-sm text-muted-foreground">
        {Copy.codeLabel}: <span className="font-medium text-foreground">{view.code}</span>
      </p>
      <ShareButtons link={view.link} onCopy={copy} />
    </section>
  );
}

function ShareButtons({ link, onCopy }: Readonly<{ link: string; onCopy: () => void }>) {
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <Button asChild>
        <a
          href={WHATSAPP_SHARE + encodeURIComponent(Copy.shareText(link))}
          target="_blank"
          rel="noreferrer"
        >
          {Copy.share}
        </a>
      </Button>
      <Button type="button" variant="outline" onClick={onCopy}>
        {Copy.copy}
      </Button>
    </div>
  );
}
