import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relativeTime } from './relative.ts';

const NOW = Date.parse('2026-12-09T12:00:00Z');

test('moins d’une minute : à l’instant', () => {
  assert.equal(relativeTime('2026-12-09T11:59:40Z', NOW), 'à l’instant');
});

test('heures et jours en français', () => {
  assert.equal(relativeTime('2026-12-09T10:00:00Z', NOW), 'il y a 2 heures');
  assert.equal(relativeTime('2026-12-06T12:00:00Z', NOW), 'il y a 3 jours');
});
