import {
  Gauge,
  GraduationCap,
  CalendarDays,
  CalendarOff,
  Clock,
  ListChecks,
  MapPin,
  MessageCircle,
  Package,
  Store,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Route } from '@/routes';

/** The drawing each settings topic carries, on its summary card and on top of its editor. */
export const TOPIC_ICONS: Readonly<Record<string, LucideIcon>> = {
  [Route.clinicBusiness]: Store,
  [Route.clinicArea]: GraduationCap,
  [Route.clinicFind]: Store,
  [Route.clinicServices]: ListChecks,
  [Route.clinicPackages]: Package,
  [Route.clinicHours]: Clock,
  [Route.clinicTimeOff]: CalendarOff,
  [Route.clinicProServices]: Clock,
  [Route.clinicAddress]: MapPin,
  [Route.clinicTeam]: Users,
  [Route.clinicPayments]: Wallet,
  [Route.clinicCalendar]: CalendarDays,
  [Route.clinicWhatsapp]: MessageCircle,
  [Route.usage]: Gauge,
};
