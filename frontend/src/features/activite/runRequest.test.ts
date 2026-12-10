import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runRequestState } from './runRequest.ts';

const pending = { requested_at: '2026-12-10T10:00:00Z', claimed_at: null };
const NOW = Date.parse('2026-12-10T10:10:00Z');
const claimed = { requested_at: '2026-12-10T10:00:00Z', claimed_at: '2026-12-10T10:01:00Z' };

test('runRequestState : aucune demande ou demande sans run en cours', () => {
  assert.equal(runRequestState(null, null, NOW), 'idle');
  assert.equal(runRequestState(undefined, { started_at: '2026-12-10T10:01:00Z' }, NOW), 'idle');
});

test('runRequestState : demande en attente', () => {
  assert.equal(runRequestState(pending, { started_at: '2026-12-10T09:00:00Z', status: 'ok' }, NOW), 'pending');
});

test('runRequestState : demande prise et passage non terminé', () => {
  assert.equal(runRequestState(claimed, { started_at: '2026-12-10T10:01:05Z' }, NOW), 'running');
});

test('runRequestState : passage terminé, absent ou antérieur à la demande', () => {
  assert.equal(runRequestState(claimed, { started_at: '2026-12-10T10:01:05Z', status: 'ok' }, NOW), 'idle');
  assert.equal(runRequestState(claimed, null, NOW), 'idle');
  assert.equal(runRequestState(claimed, { started_at: '2026-12-10T08:00:00Z' }, NOW), 'idle');
});

test('runRequestState : demande prise depuis moins de 3 minutes sans run correspondant', () => {
  assert.equal(runRequestState(claimed, null, Date.parse('2026-12-10T10:03:00Z')), 'running');
  assert.equal(runRequestState(claimed, { started_at: '2026-12-10T08:00:00Z', status: 'ok' }, Date.parse('2026-12-10T10:03:00Z')), 'running');
});

test('runRequestState : demande prise depuis 3 minutes ou plus sans run correspondant', () => {
  assert.equal(runRequestState(claimed, null, Date.parse('2026-12-10T10:04:00Z')), 'idle');
});

test('runRequestState : demande en attente depuis plus de 10 minutes', () => {
  assert.equal(runRequestState(pending, null, Date.parse('2026-12-10T10:10:00Z')), 'pending');
  assert.equal(runRequestState(pending, null, Date.parse('2026-12-10T10:10:01Z')), 'stale');
});

test('runRequestState : run sans statut démarré depuis plus de 50 minutes', () => {
  const run = { started_at: '2026-12-10T10:01:05Z' };
  assert.equal(runRequestState(claimed, run, Date.parse('2026-12-10T10:51:05Z')), 'running');
  assert.equal(runRequestState(claimed, run, Date.parse('2026-12-10T10:51:06Z')), 'idle');
});
