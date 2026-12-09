import type { AgentRunKind, AgentRunStatus, OfferKind, OfferRemote, OfferStatus } from './api/types.ts';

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
