import { Navigate } from 'react-router';
import { authClient } from '@/lib/auth-client';
import { Route } from '@/routes';
import { TeamRole } from '../team/team-copy';
import { AskScreen } from './ask-screen';
import { ResultsScreen } from './results-screen';

/** Mirrors the API (H-61): the receptionist has no `results: read`. Unknown role counts as yes. */
export const useCanSeeResults = () =>
  authClient.useActiveMember().data?.role !== TeamRole.receptionist;

/** The Resultados route: sends the receptionist home instead of showing a 403. */
export function ResultsRoute() {
  return useCanSeeResults() ? <ResultsScreen /> : <Navigate to={Route.home} replace />;
}

/** JOR-06 "Perguntar": the same gate as Resultados. */
export function AskRoute() {
  return useCanSeeResults() ? <AskScreen /> : <Navigate to={Route.home} replace />;
}
