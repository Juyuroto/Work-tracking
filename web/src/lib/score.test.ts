import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampScore, scoreDescription, scoreLevel } from './score.ts';

test('scoreLevel suit les tranches de la charte', () => {
  assert.equal(scoreLevel(0).tone, 'low');
  assert.equal(scoreLevel(39).tone, 'low');
  assert.equal(scoreLevel(40).tone, 'medium');
  assert.equal(scoreLevel(59).tone, 'medium');
  assert.equal(scoreLevel(60).tone, 'good');
  assert.equal(scoreLevel(79).tone, 'good');
  assert.equal(scoreLevel(80).tone, 'excellent');
  assert.equal(scoreLevel(100).tone, 'excellent');
});

test('scoreLevel gère les scores absents ou hors bornes', () => {
  assert.equal(scoreLevel(undefined).tone, 'none');
  assert.equal(scoreLevel(null).tone, 'none');
  assert.equal(scoreLevel(Number.NaN).tone, 'none');
  assert.equal(scoreLevel(150).tone, 'excellent');
  assert.equal(scoreLevel(-5).tone, 'low');
});

test('clampScore arrondit et borne', () => {
  assert.equal(clampScore(72.6), 73);
  assert.equal(clampScore(140), 100);
  assert.equal(clampScore(-1), 0);
});

test('scoreDescription', () => {
  assert.equal(scoreDescription(82), 'Score 82 sur 100, excellent');
  assert.equal(scoreDescription(undefined), 'Non noté');
});
