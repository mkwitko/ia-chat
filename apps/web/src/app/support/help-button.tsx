import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';

/** The way out of any dead end: opens Ajuda, where the team answers on WhatsApp or e-mail. */
export function HelpButton({ label }: Readonly<{ label: string }>) {
  return (
    <Button asChild variant="outline" className="justify-self-start">
      <Link to={Route.support}>{label}</Link>
    </Button>
  );
}
