import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMonths, formatStart } from './dates.ts';

test('formatStart écrit le mois en français sans décalage de fuseau', () => {
  assert.equal(formatStart('2027-04-01'), 'Début avril 2027');
  assert.equal(formatStart('2027-12-31'), 'Début décembre 2027');
  assert.equal(formatStart('2027-01-01T00:00:00Z'), 'Début janvier 2027');
});

test('formatStart renvoie null si la valeur est absente ou invalide', () => {
  assert.equal(formatStart(null), null);
  assert.equal(formatStart(undefined), null);
  assert.equal(formatStart(''), null);
  assert.equal(formatStart('bientôt'), null);
  assert.equal(formatStart('2027-13-01'), null);
});

test('formatMonths formate les mois', () => {
  assert.equal(formatMonths(6), '6 mois');
});

test('formatMonths renvoie null si absente, nulle ou négative', () => {
  assert.equal(formatMonths(null), null);
  assert.equal(formatMonths(undefined), null);
  assert.equal(formatMonths(0), null);
  assert.equal(formatMonths(-2), null);
});
