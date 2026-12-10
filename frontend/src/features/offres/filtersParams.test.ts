import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_FILTERS } from './filters.ts';
import { filtersFromParams, filtersToParams } from './filtersParams.ts';

test('sans paramètre, les filtres par défaut sont renvoyés', () => {
  assert.deepEqual(filtersFromParams(new URLSearchParams()), DEFAULT_FILTERS);
});

test('les valeurs par défaut ne sont pas écrites dans l’URL', () => {
  assert.equal(filtersToParams(DEFAULT_FILTERS).toString(), '');
});

test('aller-retour : tous statuts et filtres complets', () => {
  const filters = { status: '', kind: 'stage', minScore: 70, q: 'réseau', sort: 'recent' } as const;
  assert.deepEqual(filtersFromParams(filtersToParams(filters)), filters);
  assert.equal(filtersToParams({ ...DEFAULT_FILTERS, status: '' }).get('statut'), 'tous');
});

test('une valeur inconnue revient au défaut', () => {
  const params = new URLSearchParams('statut=hack&type=x&score=55&tri=y');
  assert.deepEqual(filtersFromParams(params), DEFAULT_FILTERS);
});
