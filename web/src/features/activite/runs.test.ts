import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relativeTime, runStats, sourceBars, sourceSummaries } from './runs.ts';

test('sourceSummaries trie les sources et accorde au pluriel', () => {
  assert.deepEqual(sourceSummaries({ wttj: { seen: 10, added: 1 }, france_travail: { seen: 1, added: 0 } }), [
    'france_travail : 1 vue, 0 ajoutée',
    'wttj : 10 vues, 1 ajoutée',
  ]);
  assert.deepEqual(sourceSummaries(undefined), []);
});

const run = (id: number, started_at: string, status: 'ok' | 'partiel' | 'erreur' | undefined, offers_added: number) =>
  ({ id, kind: 'matin', started_at, status, offers_added }) as const;

test('runStats calcule totaux, taux de succès et dernier passage', () => {
  const stats = runStats([run(1, '2026-12-08T07:00:00Z', 'ok', 3), run(2, '2026-12-09T07:00:00Z', 'erreur', 2), run(3, '2026-12-09T12:00:00Z', undefined, 0)]);
  assert.equal(stats.count, 3);
  assert.equal(stats.added, 5);
  assert.equal(stats.successRate, 50);
  assert.equal(stats.last?.id, 3);
  assert.equal(runStats([]).successRate, null);
});

test('sourceBars normalise les barres sur la source la plus vue', () => {
  const [a, b] = sourceBars({ b: { seen: 10, added: 5 }, a: { seen: 40, added: 4 } });
  assert.ok(a && b);
  assert.deepEqual([a.name, a.seenPct, a.addedPct, a.text], ['a', 100, 10, '40 vues, 4 ajoutées']);
  assert.deepEqual([b.name, b.seenPct, b.addedPct], ['b', 25, 13]);
  assert.deepEqual(sourceBars(undefined), []);
});

test('relativeTime formate en français', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  assert.equal(relativeTime('2026-12-09T11:59:40Z', now), 'à l’instant');
  assert.equal(relativeTime('2026-12-09T11:30:00Z', now), 'il y a 30 minutes');
  assert.equal(relativeTime('2026-12-08T12:00:00Z', now), 'hier');
});
