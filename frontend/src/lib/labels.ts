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

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  nouvelle: 'Nouvelle',
  retenue: 'Retenue',
  ecartee: 'Écartée',
  expiree: 'Expirée',
};

export const OFFER_KIND_LABELS: Record<OfferKind, string> = {
  stage: 'Stage',
  alternance: 'Alternance',
};

export const OFFER_REMOTE_LABELS: Record<OfferRemote, string> = {
  non: 'Sur site',
  partiel: 'Télétravail partiel',
  total: 'Télétravail total',
};

export const RUN_KIND_LABELS: Record<AgentRunKind, string> = {
  matin: 'Matin',
  midi: 'Midi',
  soir: 'Soir',
  manuel: 'Manuel',
};

export const RUN_STATUS_LABELS: Record<AgentRunStatus, string> = {
  ok: 'Réussi',
  partiel: 'Partiel',
  erreur: 'Erreur',
};

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'a_postuler',
  'envoyee',
  'relancee',
  'entretien',
  'offre',
  'refus',
  'sans_reponse',
];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  a_postuler: 'À postuler',
  envoyee: 'Envoyée',
  relancee: 'Relancée',
  entretien: 'Entretien',
  offre: 'Offre reçue',
  refus: 'Refus',
  sans_reponse: 'Sans réponse',
};

export const APPLICATION_KIND_LABELS: Record<ApplicationKind, string> = {
  stage: 'Stage',
  alternance: 'Alternance',
  cdi: 'CDI',
  cdd: 'CDD',
  autre: 'Autre',
};

export const INTERACTION_KIND_LABELS: Record<InteractionKind, string> = {
  mail: 'Mail',
  appel: 'Appel',
  entretien: 'Entretien',
  salon: 'Salon',
  autre: 'Autre',
};

export function options<T extends string>(labels: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}
