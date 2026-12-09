import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relativeTime } from './relativeDate.ts';

const NOW = new Date('2026-12-09T12:00:00Z');

test('relativeTime choisit l’unité la plus grande qui convient', () => {
  assert.equal(relativeTime('2026-12-09T11:55:00Z', NOW), 'il y a 5 minutes');
  assert.equal(relativeTime('2026-12-09T09:00:00Z', NOW), 'il y a 3 heures');
  assert.equal(relativeTime('2026-12-08T12:00:00Z', NOW), 'hier');
  assert.equal(relativeTime('2026-12-06T12:00:00Z', NOW), 'il y a 3 jours');
  assert.equal(relativeTime('2026-09-09T12:00:00Z', NOW), 'il y a 3 mois');
});

test('relativeTime reste lisible pour l’instant présent', () => {
  assert.equal(relativeTime('2026-12-09T12:00:10Z', NOW), 'cette minute-ci');
});
