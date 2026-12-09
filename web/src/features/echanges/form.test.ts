import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyInteraction, interactionToValues, validateInteraction, valuesToInteraction } from './form.ts';

test('nouvel échange : date du jour, type mail, ids fixés par la fiche', () => {
  const values = emptyInteraction('2026-12-09', '4', '');
  assert.deepEqual(values, { application_id: '4', contact_id: '', happened_on: '2026-12-09', kind: 'mail', summary: '' });
  assert.deepEqual(validateInteraction(values), {});
});

test('aller-retour échange', () => {
  const values = interactionToValues({
    id: 1,
    created_at: 'a',
    updated_at: 'b',
    application_id: 4,
    contact_id: 8,
    happened_on: '2026-12-01',
    kind: 'appel',
    summary: 'Appel RH',
  });
  assert.deepEqual(valuesToInteraction(values), {
    application_id: 4,
    contact_id: 8,
    happened_on: '2026-12-01',
    kind: 'appel',
    summary: 'Appel RH',
  });
});

test('candidature et date obligatoires, type inconnu ramené à mail', () => {
  assert.deepEqual(Object.keys(validateInteraction(emptyInteraction('', '', ''))).sort(), ['application_id', 'happened_on']);
  assert.equal(valuesToInteraction({ ...emptyInteraction('2026-12-09', '1'), kind: 'zzz' }).kind, 'mail');
});
