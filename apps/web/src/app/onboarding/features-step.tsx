import { authClient } from '@/lib/auth-client';
import { FeatureList } from '../features/feature-list';
import { TeamRole } from '../team/team-copy';
import { WizardCopy } from './wizard-copy';

/** Setup, "Recursos": the same switches as Conta › Recursos; only the owner decides them. */
export function FeaturesStep() {
  const owner = authClient.useActiveMember().data?.role === TeamRole.owner;
  if (!owner) return <p className="text-base">{WizardCopy.featuresOwnerOnly}</p>;
  return <FeatureList withLinks={false} />;
}
