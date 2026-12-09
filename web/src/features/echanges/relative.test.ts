import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relativeDay } from './relative.ts';

test('dates relatives', () => {
  const today = '2026-12-09';
  assert.equal(relativeDay('2026-12-09', today), 'Aujourd’hui');
  assert.equal(relativeDay('2026-12-08', today), 'Hier');
  assert.equal(relativeDay('2026-12-10', today), 'Demain');
  assert.equal(relativeDay('2026-12-02', today), 'Il y a 7 j');
  assert.equal(relativeDay('2026-10-09', today), 'Il y a 2 mois');
  assert.equal(relativeDay('2026-12-19', today), 'Dans 10 j');
  assert.equal(relativeDay('2024-12-09', today), 'Il y a 2 ans');
});
