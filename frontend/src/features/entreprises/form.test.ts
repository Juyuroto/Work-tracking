import assert from 'node:assert/strict';
import { test } from 'node:test';
import { companyToValues, EMPTY_COMPANY, validateCompany, valuesToCompany } from './form.ts';

test('aller-retour entreprise, champs vides omis du JSON', () => {
  const values = companyToValues({ id: 1, created_at: 'a', updated_at: 'b', name: 'Acme', city: 'Bordeaux' });
  assert.equal(values.sector, '');
  const body = valuesToCompany(values);
  assert.equal(JSON.stringify(body), '{"name":"Acme","city":"Bordeaux"}');
});

test('le nom est obligatoire', () => {
  assert.deepEqual(Object.keys(validateCompany(EMPTY_COMPANY)), ['name']);
  assert.deepEqual(validateCompany({ ...EMPTY_COMPANY, name: 'Acme' }), {});
});

test('site web sans https:// refusé', () => {
  assert.equal(validateCompany({ ...EMPTY_COMPANY, name: 'Acme', website: 'acme.test' }).website, 'Adresse complète, avec https://');
  assert.deepEqual(validateCompany({ ...EMPTY_COMPANY, name: 'Acme', website: 'https://acme.test' }), {});
});
