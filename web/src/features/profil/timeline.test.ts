import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthSpan, periodLabel, summarizePeriods } from './timeline.ts';

test('monthSpan counts months inclusively and rejects invalid ranges', () => {
  assert.equal(monthSpan('2027-04', '2027-07'), 4);
  assert.equal(monthSpan('2027-04', '2027-04'), 1);
  assert.equal(monthSpan('2027-04', '2027-03'), null);
  assert.equal(monthSpan('2027-04', ''), null);
  assert.equal(monthSpan('abc', '2027-04'), null);
});

test('periodLabel falls back when dates are missing', () => {
  assert.equal(periodLabel('', ''), 'Début à renseigner');
  assert.match(periodLabel('2027-04', ''), /^À partir de /);
  assert.match(periodLabel('2027-04', '2027-07'), /4 mois$/);
});

test('summarizePeriods spans earliest start to latest end', () => {
  assert.equal(summarizePeriods([]), '');
  assert.equal(summarizePeriods([{ debut: 'x', fin: '' }]), '');
  assert.match(summarizePeriods([{ debut: '2027-09', fin: '' }, { debut: '2027-04', fin: '2027-07' }]), /→/);
});
