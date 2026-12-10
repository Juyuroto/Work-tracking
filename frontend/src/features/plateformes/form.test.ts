import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PLATFORM, platformToValues, swapMoves, validatePlatform, valuesToCreate, valuesToUpdate } from './form.ts';

test('le nom est obligatoire', () => {
  assert.deepEqual(Object.keys(validatePlatform(EMPTY_PLATFORM)), ['name']);
  assert.deepEqual(validatePlatform({ ...EMPTY_PLATFORM, name: 'JobTeaser' }), {});
});

test('URL sans https:// refusée, vide acceptée', () => {
  assert.equal(validatePlatform({ name: 'A', url: 'site.test', notes: '' }).url, 'Adresse complète, avec https://');
  assert.equal(validatePlatform({ name: 'A', url: 'javascript:alert(1)', notes: '' }).url, 'Adresse complète, avec https://');
  assert.deepEqual(validatePlatform({ name: 'A', url: 'https://site.test', notes: '' }), {});
});

test('création : champs vides omis ; modification : chaînes vides pour effacer', () => {
  const values = { name: ' JobTeaser ', url: '', notes: ' ' };
  assert.equal(JSON.stringify(valuesToCreate(values)), '{"name":"JobTeaser"}');
  assert.deepEqual(valuesToUpdate(values), { name: 'JobTeaser', url: '', notes: '' });
  assert.deepEqual(platformToValues({ name: 'A' }), { name: 'A', url: '', notes: '' });
});

test('swapMoves échange les positions des deux voisines', () => {
  const items = [
    { id: 1, position: 1 },
    { id: 2, position: 2 },
    { id: 3, position: 5 },
  ];
  assert.deepEqual(swapMoves(items, 1, -1), [{ id: 2, position: 1 }, { id: 1, position: 2 }]);
  assert.deepEqual(swapMoves(items, 1, 1), [{ id: 2, position: 5 }, { id: 3, position: 2 }]);
  assert.equal(swapMoves(items, 0, -1), null);
  assert.equal(swapMoves(items, 2, 1), null);
});

test('swapMoves avec positions égales : seule la source déplacée change', () => {
  const items = [
    { id: 1, position: 3 },
    { id: 2, position: 3 },
  ];
  assert.deepEqual(swapMoves(items, 1, -1), [{ id: 2, position: 2 }]);
  assert.deepEqual(swapMoves(items, 0, 1), [{ id: 1, position: 4 }]);
});
