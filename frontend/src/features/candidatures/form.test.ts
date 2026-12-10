import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applicationToValues, emptyApplication, validateApplication, valuesToApplication, withLiveFields } from './form.ts';
import type { Application } from '../../lib/api/types.ts';

const application: Application = {
  id: 4,
  created_at: 'x',
  updated_at: 'y',
  company_id: 7,
  offer_id: 12,
  title: 'Admin systèmes',
  kind: 'alternance',
  status: 'entretien',
  url: 'https://exemple.test/o',
  applied_on: '2026-12-01',
  next_action_on: '2026-12-15',
  cover_letter: 'Bonjour',
};

test('aller-retour formulaire et JSON : l’offre liée est conservée et les champs vides omis', () => {
  const body = valuesToApplication(applicationToValues(application), application.offer_id);
  assert.deepEqual(body, {
    company_id: 7,
    offer_id: 12,
    title: 'Admin systèmes',
    kind: 'alternance',
    status: 'entretien',
    url: 'https://exemple.test/o',
    applied_on: '2026-12-01',
    next_action: undefined,
    next_action_on: '2026-12-15',
    cv_version: undefined,
    cover_letter: 'Bonjour',
    notes: undefined,
  });
  assert.equal(JSON.stringify(body).includes('notes'), false);
});

test('valuesToApplication retombe sur des valeurs valides pour type et statut', () => {
  const body = valuesToApplication({ ...emptyApplication('3'), title: ' Stage ', kind: 'x', status: 'y' });
  assert.equal(body.kind, 'stage');
  assert.equal(body.status, 'a_postuler');
  assert.equal(body.title, 'Stage');
  assert.equal(body.company_id, 3);
});

test('validateApplication exige intitulé et entreprise', () => {
  assert.deepEqual(Object.keys(validateApplication(emptyApplication())).sort(), ['company_id', 'title']);
  assert.deepEqual(validateApplication({ ...emptyApplication('3'), title: 'x' }), {});
});

test('validateApplication refuse un lien sans protocole', () => {
  const base = { ...emptyApplication('3'), title: 'x' };
  assert.deepEqual(validateApplication({ ...base, url: 'example.com/job' }), { url: 'Adresse complète, avec https://' });
  assert.deepEqual(validateApplication({ ...base, url: 'https://example.com/job' }), {});
});

test('withLiveFields reprend le statut du serveur et la date d’envoi posée ailleurs si elle n’a pas été touchée', () => {
  const initial = applicationToValues({ ...application, status: 'a_postuler', applied_on: undefined });
  const live: Application = { ...application, status: 'envoyee', applied_on: '2026-12-09' };
  const untouched = withLiveFields(initial, initial, live);
  assert.equal(untouched.status, 'envoyee');
  assert.equal(untouched.applied_on, '2026-12-09');
  const edited = withLiveFields({ ...initial, applied_on: '2026-11-30' }, initial, live);
  assert.equal(edited.applied_on, '2026-11-30');
  assert.equal(edited.status, 'envoyee');
});
