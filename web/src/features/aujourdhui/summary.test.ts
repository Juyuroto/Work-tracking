import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasNothingToDo, runSummary, statusCounts, totalCount } from './summary.ts';
import type { AgentRun } from '../../lib/api/types.ts';

test('statusCounts liste tous les statuts dans l’ordre du kanban, 0 si absent', () => {
  const counts = statusCounts({ envoyee: 3, refus: 1, inconnu: 9 });
  assert.deepEqual(counts.map((item) => item.status), ['a_postuler', 'envoyee', 'relancee', 'entretien', 'offre', 'refus', 'sans_reponse']);
  assert.equal(counts[0]?.count, 0);
  assert.equal(counts[1]?.count, 3);
  assert.equal(totalCount(counts), 4);
});

test('hasNothingToDo n’est vrai que sans offre, sans relance et sans candidature à envoyer', () => {
  assert.equal(hasNothingToDo(0, 0, 0), true);
  assert.equal(hasNothingToDo(1, 0, 0), false);
  assert.equal(hasNothingToDo(0, 2, 0), false);
  assert.equal(hasNothingToDo(0, 0, 1), false);
});

test('runSummary accorde le pluriel et signale un passage en cours', () => {
  const run: AgentRun = { id: 1, kind: 'matin', started_at: 'a', offers_added: 1, finished_at: 'b' };
  assert.equal(runSummary(run), '1 offre ajoutée');
  assert.equal(runSummary({ ...run, offers_added: 0 }), '0 offre ajoutée');
  assert.equal(runSummary({ ...run, offers_added: 3 }), '3 offres ajoutées');
  assert.equal(runSummary({ ...run, finished_at: undefined, offers_added: 2 }), 'En cours, 2 offres ajoutées');
});
