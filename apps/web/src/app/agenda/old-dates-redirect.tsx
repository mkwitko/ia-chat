import { Navigate, useLocation } from 'react-router';
import { Route } from '@/routes';

/** The old "Folgas e férias" and "Dias especiais" links open "Datas diferentes" (H-213). */
export function OldDatesRedirect() {
  const { search } = useLocation();
  return <Navigate to={`${Route.clinicDates}${search}`} replace />;
}
