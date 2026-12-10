import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionDueState, applyStatus, groupByStatus, isDue, revertStatus } from './kanban.ts';
import type { Application } from '../../lib/api/types.ts';

function application(id: number, status: Application['status'], updatedAt: string): Application {
  return { id, status, updated_at: updatedAt, created_at: updatedAt, company_id: 1, title: `c${id}`, kind: 'stage' };
}

test('groupByStatus crée toutes les colonnes et trie du plus récent au plus ancien', () => {
  const columns = groupByStatus([
    application(1, 'envoyee', '2026-12-01T10:00:00Z'),
    application(2, 'envoyee', '2026-12-05T10:00:00Z'),
    application(3, 'refus', '2026-12-02T10:00:00Z'),
  ]);
  assert.deepEqual(Object.keys(columns), ['a_postuler', 'envoyee', 'relancee', 'entretien', 'offre', 'refus', 'sans_reponse']);
  assert.deepEqual(columns.envoyee.map((item) => item.id), [2, 1]);
  assert.deepEqual(columns.refus.map((item) => item.id), [3]);
  assert.equal(columns.a_postuler.length, 0);
});

test('applyStatus ne change que la candidature visée, sans muter la liste', () => {
  const list = [application(1, 'envoyee', 'a'), application(2, 'envoyee', 'b')];
  const moved = applyStatus(list, 2, 'entretien');
  assert.deepEqual(moved.map((item) => item.status), ['envoyee', 'entretien']);
  assert.equal(list[1]?.status, 'envoyee');
  assert.equal(groupByStatus(moved).entretien.length, 1);
});

test('isDue compare la date de prochaine action à aujourd’hui', () => {
  assert.equal(isDue('2026-12-09', '2026-12-09'), true);
  assert.equal(isDue('2026-12-08', '2026-12-09'), true);
  assert.equal(isDue('2026-12-10', '2026-12-09'), false);
  assert.equal(isDue(undefined, '2026-12-09'), false);
});

test('actionDueState distingue retard, aujourd’hui et futur', () => {
  assert.equal(actionDueState('2026-12-08', '2026-12-09'), 'overdue');
  assert.equal(actionDueState('2026-12-09', '2026-12-09'), 'today');
  assert.equal(actionDueState('2026-12-10', '2026-12-09'), null);
  assert.equal(actionDueState(undefined, '2026-12-09'), null);
});

test('revertStatus ne restaure que la carte visée et seulement si elle porte encore le statut échoué', () => {
  const list = [application(1, 'entretien', 'a'), application(2, 'entretien', 'b')];
  const reverted = revertStatus(list, 1, 'entretien', 'envoyee');
  assert.deepEqual(reverted.map((item) => item.status), ['envoyee', 'entretien']);
  const moved = revertStatus([application(1, 'offre', 'a')], 1, 'entretien', 'envoyee');
  assert.equal(moved[0]?.status, 'offre');
});
