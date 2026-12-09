import assert from 'node:assert/strict';
import { test } from 'node:test';
import { optionalId, optionalText, pickEnum, requiredErrors } from './form.ts';

test('optionalText retire les espaces et omet le vide', () => {
  assert.equal(optionalText('  Bordeaux '), 'Bordeaux');
  assert.equal(optionalText('   '), undefined);
});

test('optionalId n’accepte que les entiers positifs', () => {
  assert.equal(optionalId('12'), 12);
  for (const value of ['', '0', '-3', '1.5', 'x']) assert.equal(optionalId(value), undefined);
});

test('pickEnum retombe sur la valeur par défaut', () => {
  assert.equal(pickEnum('cdd', ['cdi', 'cdd'], 'cdi'), 'cdd');
  assert.equal(pickEnum('x', ['cdi', 'cdd'], 'cdi'), 'cdi');
});

test('requiredErrors signale les champs vides', () => {
  assert.deepEqual(requiredErrors({ name: ' ', city: '' }, ['name']), { name: 'Ce champ est obligatoire.' });
  assert.deepEqual(requiredErrors({ name: 'x' }, ['name']), {});
});
