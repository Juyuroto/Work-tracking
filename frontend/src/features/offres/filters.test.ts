import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeFilterCount, countLabel, DEFAULT_FILTERS, filtersFromForm, offersQuery, PAGE_SIZE } from './filters.ts';

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

test('offersQuery omet les filtres vides et envoie le tri et la limite', () => {
  assert.deepEqual(offersQuery({ status: '', kind: '', minScore: 0, q: '', sort: 'score' }), { sort: 'score', limit: PAGE_SIZE });
  assert.deepEqual(offersQuery(DEFAULT_FILTERS), { sort: 'score', limit: PAGE_SIZE, status: 'nouvelle' });
});

test('offersQuery traduit tous les filtres et renvoie le curseur tel quel', () => {
  const query = offersQuery({ status: 'ecartee', kind: 'alternance', minScore: 70, q: 'devops', sort: 'recent' }, 'eyJpIjo5fQ');
  assert.deepEqual(query, {
    sort: 'recent',
    limit: PAGE_SIZE,
    status: 'ecartee',
    kind: 'alternance',
    min_score: 70,
    q: 'devops',
    cursor: 'eyJpIjo5fQ',
  });
});

test('filtersFromForm lit le formulaire et rejette les valeurs inconnues', () => {
  assert.deepEqual(
    filtersFromForm(formData({ status: 'retenue', kind: 'stage', min_score: '80', q: '  réseau ', sort: 'recent' })),
    { status: 'retenue', kind: 'stage', minScore: 80, q: 'réseau', sort: 'recent' },
  );
  assert.deepEqual(
    filtersFromForm(formData({ status: 'hack', kind: '', min_score: '999', q: '', sort: 'x' })),
    { status: '', kind: '', minScore: 100, q: '', sort: 'score' },
  );
  assert.equal(filtersFromForm(formData({ min_score: 'abc' })).minScore, 0);
});

test('countLabel accorde au pluriel et signale la suite', () => {
  assert.equal(countLabel(0, false), 'Aucune offre ne correspond à ces filtres.');
  assert.equal(countLabel(1, false), '1 offre affichée.');
  assert.equal(countLabel(20, true), '20 offres affichées, d’autres sont disponibles.');
});

test('activeFilterCount ignore les valeurs par défaut', () => {
  assert.equal(activeFilterCount(DEFAULT_FILTERS), 0);
  assert.equal(activeFilterCount({ status: '', kind: 'stage', minScore: 60, q: 'go', sort: 'recent' }), 5);
});
