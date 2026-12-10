import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contactToValues, EMPTY_CONTACT, validateContact, valuesToContact } from './form.ts';

test('aller-retour contact avec entreprise liée', () => {
  const values = contactToValues({ id: 1, created_at: 'a', updated_at: 'b', name: 'Jeanne', company_id: 9, email: 'j@exemple.test' });
  assert.equal(values.company_id, '9');
  assert.equal(JSON.stringify(valuesToContact(values)), '{"company_id":9,"name":"Jeanne","email":"j@exemple.test"}');
});

test('retirer l’entreprise la vide dans le JSON', () => {
  const body = valuesToContact({ ...EMPTY_CONTACT, name: 'Jeanne', company_id: '' });
  assert.equal(JSON.stringify(body), '{"name":"Jeanne"}');
});

test('le nom est obligatoire', () => {
  assert.deepEqual(Object.keys(validateContact(EMPTY_CONTACT)), ['name']);
});

test('e-mail invalide refusé, e-mail valide ou vide accepté', () => {
  assert.equal(validateContact({ ...EMPTY_CONTACT, name: 'Jeanne', email: 'jeanne@' }).email, 'Adresse e-mail invalide');
  assert.equal(validateContact({ ...EMPTY_CONTACT, name: 'Jeanne', email: 'a b@c.d' }).email, 'Adresse e-mail invalide');
  assert.deepEqual(validateContact({ ...EMPTY_CONTACT, name: 'Jeanne', email: 'j@exemple.test' }), {});
  assert.deepEqual(validateContact({ ...EMPTY_CONTACT, name: 'Jeanne' }), {});
});

test('LinkedIn sans https:// refusé', () => {
  assert.equal(validateContact({ ...EMPTY_CONTACT, name: 'Jeanne', linkedin: 'linkedin.com/in/j' }).linkedin, 'Adresse complète, avec https://');
  assert.deepEqual(validateContact({ ...EMPTY_CONTACT, name: 'Jeanne', linkedin: 'https://linkedin.com/in/j' }), {});
});
