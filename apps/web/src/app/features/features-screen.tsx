import { Route } from '@/routes';
import { AccountCopy } from '../account-settings/account-copy';
import { EditorScreen } from '../screens/editor-screen';
import { FeatureList } from './feature-list';
import { FeaturesCopy as Copy } from './features-copy';

/** Conta › Recursos (H-51): one switch per feature; outside the plan, the plan that has it. */
export function FeaturesScreen() {
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
      bare
    >
      <FeatureList />
    </EditorScreen>
  );
}
