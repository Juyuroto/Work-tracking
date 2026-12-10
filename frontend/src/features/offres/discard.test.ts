import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildDiscardReason } from './discard.ts';

test('buildDiscardReason combine le choix rapide et la précision', () => {
  assert.equal(buildDiscardReason('Hors profil', ''), 'Hors profil');
  assert.equal(buildDiscardReason('Hors profil', '  dev pur '), 'Hors profil : dev pur');
  assert.equal(buildDiscardReason('', 'texte libre'), 'texte libre');
});

test('buildDiscardReason exige une raison', () => {
  assert.equal(buildDiscardReason('', '   '), null);
  assert.equal(buildDiscardReason('Autre', ''), null);
  assert.equal(buildDiscardReason('Autre', 'précisé'), 'précisé');
});
