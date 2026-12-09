import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceSummaries } from './runs.ts';

test('sourceSummaries trie les sources et accorde au pluriel', () => {
  assert.deepEqual(sourceSummaries({ wttj: { seen: 10, added: 1 }, france_travail: { seen: 1, added: 0 } }), [
    'france_travail : 1 vue, 0 ajoutée',
    'wttj : 10 vues, 1 ajoutée',
  ]);
  assert.deepEqual(sourceSummaries(undefined), []);
});
