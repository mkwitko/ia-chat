import {
  Activity,
  Apple,
  AudioLines,
  Bone,
  Brain,
  BriefcaseMedical,
  Dumbbell,
  Flower2,
  Footprints,
  Hand,
  HandHeart,
  PersonStanding,
  Plus,
  Scissors,
  Smile,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react';

// A drawing per area (owner, 02/12/2026: the setup looked bare); unknown areas get the generic one.
const ICONS: Readonly<Record<string, LucideIcon>> = {
  quiropraxia: Bone,
  fisioterapia: Activity,
  psicologia: Brain,
  nutricao: Apple,
  'salao-de-beleza': Scissors,
  odontologia: Smile,
  fonoaudiologia: AudioLines,
  'terapia-ocupacional': Hand,
  acupuntura: Sparkles,
  pilates: PersonStanding,
  massoterapia: HandHeart,
  estetica: Flower2,
  'personal-trainer': Dumbbell,
  podologia: Footprints,
  medicina: Stethoscope,
  outra: Plus,
};

export const areaIcon = (specialty: string): LucideIcon => ICONS[specialty] ?? BriefcaseMedical;
