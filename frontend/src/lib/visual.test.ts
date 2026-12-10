import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  APPLICATION_STATUS_ICONS,
  INTERACTION_ICONS,
  OFFER_STATUS_ICONS,
  RUN_STATUS_TONES,
  offerSourceIcon,
} from './visual.ts';
import { APPLICATION_STATUSES, INTERACTION_KIND_LABELS, OFFER_STATUS_LABELS } from './labels.ts';

test('chaque statut de candidature a une icône', () => {
  for (const status of APPLICATION_STATUSES) assert.ok(APPLICATION_STATUS_ICONS[status]);
});

test('chaque statut d’offre et type d’échange a une icône', () => {
  for (const status of Object.keys(OFFER_STATUS_LABELS)) assert.ok(OFFER_STATUS_ICONS[status as keyof typeof OFFER_STATUS_ICONS]);
  for (const kind of Object.keys(INTERACTION_KIND_LABELS)) assert.ok(INTERACTION_ICONS[kind as keyof typeof INTERACTION_ICONS]);
});

test('RUN_STATUS_TONES', () => {
  assert.deepEqual(RUN_STATUS_TONES, { ok: 'success', partiel: 'warning', erreur: 'danger' });
});

test('offerSourceIcon applique l’heuristique par mot-clé', () => {
  assert.equal(offerSourceIcon('France Travail'), 'Landmark');
  assert.equal(offerSourceIcon('Page carrières entreprise'), 'Building2');
  assert.equal(offerSourceIcon('Flux RSS'), 'Rss');
  assert.equal(offerSourceIcon('agent matin'), 'Bot');
  assert.equal(offerSourceIcon('Alerte mail'), 'Mail');
});

test('offerSourceIcon retombe sur Globe', () => {
  assert.equal(offerSourceIcon('LinkedIn'), 'Globe');
  assert.equal(offerSourceIcon(''), 'Globe');
  assert.equal(offerSourceIcon(undefined), 'Globe');
  assert.equal(offerSourceIcon(null), 'Globe');
});
