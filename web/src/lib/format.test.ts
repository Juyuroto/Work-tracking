import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDateTime, formatDay, formatDuration, todayInParis } from './format.ts';

test('formatDateTime affiche l’heure de Paris', () => {
  assert.match(formatDateTime('2026-12-09T07:30:00Z'), /9 déc\. 2026.*08:30/);
  assert.match(formatDateTime('2026-07-09T07:30:00Z'), /9 juil\. 2026.*09:30/);
});

test('formatDay ne décale pas la date', () => {
  assert.match(formatDay('2026-12-09'), /9 déc\. 2026/);
});

test('formatDuration', () => {
  assert.equal(formatDuration('2026-12-09T08:00:00Z', '2026-12-09T08:00:45Z'), '45 s');
  assert.equal(formatDuration('2026-12-09T08:00:00Z', '2026-12-09T08:02:05Z'), '2 min 05 s');
  assert.equal(formatDuration('2026-12-09T08:00:00Z', '2026-12-09T09:02:00Z'), '1 h 02 min');
  assert.equal(formatDuration('2026-12-09T08:00:00Z', '2026-12-09T07:00:00Z'), '0 s');
});

test('todayInParis donne le jour de Paris au format ISO', () => {
  assert.equal(todayInParis(new Date('2026-12-09T23:30:00Z')), '2026-12-10');
  assert.equal(todayInParis(new Date('2026-12-09T10:00:00Z')), '2026-12-09');
});
