import type {
  AgentRunKind,
  AgentRunStatus,
  ApplicationKind,
  ApplicationStatus,
  InteractionKind,
  OfferKind,
  OfferRemote,
  OfferStatus,
} from './api/types.ts';
import type { IconName } from './icons.ts';

export type SemanticTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';
export type Tone = SemanticTone | ApplicationStatus | OfferStatus;

export const APPLICATION_STATUS_ICONS: Record<ApplicationStatus, IconName> = {
  a_postuler: 'PenLine',
  envoyee: 'Send',
  relancee: 'BellRing',
  entretien: 'CalendarClock',
  offre: 'PartyPopper',
  refus: 'CircleX',
  sans_reponse: 'Hourglass',
};

export const OFFER_STATUS_ICONS: Record<OfferStatus, IconName> = {
  nouvelle: 'Sparkles',
  retenue: 'BookmarkCheck',
  ecartee: 'EyeOff',
  expiree: 'CalendarX',
};

export const INTERACTION_ICONS: Record<InteractionKind, IconName> = {
  mail: 'Mail',
  appel: 'Phone',
  entretien: 'MessagesSquare',
  salon: 'Ticket',
  autre: 'CircleEllipsis',
};

export const OFFER_KIND_ICONS: Record<OfferKind, IconName> = {
  stage: 'GraduationCap',
  alternance: 'Briefcase',
};

export const APPLICATION_KIND_ICONS: Record<ApplicationKind, IconName> = {
  stage: 'GraduationCap',
  alternance: 'Briefcase',
  cdi: 'Briefcase',
  cdd: 'Briefcase',
  autre: 'FileText',
};

export const REMOTE_ICONS: Record<OfferRemote, IconName> = {
  non: 'Building',
  partiel: 'HousePlus',
  total: 'House',
};

export const RUN_STATUS_ICONS: Record<AgentRunStatus, IconName> = {
  ok: 'CircleCheck',
  partiel: 'TriangleAlert',
  erreur: 'CircleX',
};

export const RUN_STATUS_TONES: Record<AgentRunStatus, SemanticTone> = {
  ok: 'success',
  partiel: 'warning',
  erreur: 'danger',
};

export const RUN_KIND_ICONS: Record<AgentRunKind, IconName> = {
  matin: 'Sunrise',
  midi: 'Sun',
  soir: 'Sunset',
  manuel: 'Hand',
};

const SOURCE_RULES: { icon: IconName; keywords: string[] }[] = [
  { icon: 'Landmark', keywords: ['france travail', 'pole emploi', 'pôle emploi', 'public'] },
  { icon: 'Building2', keywords: ['entreprise', 'careers'] },
  { icon: 'Mail', keywords: ['mail'] },
  { icon: 'Rss', keywords: ['flux', 'rss'] },
  { icon: 'Bot', keywords: ['agent'] },
];

export function offerSourceIcon(source: string | null | undefined): IconName {
  const normalized = (source ?? '').toLowerCase();
  const rule = SOURCE_RULES.find(({ keywords }) => keywords.some((keyword) => normalized.includes(keyword)));
  return rule ? rule.icon : 'Globe';
}
