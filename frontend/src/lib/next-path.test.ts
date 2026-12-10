import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginUrl, safeNextPath } from './next-path.ts';

test('safeNextPath garde un chemin relatif avec ses paramètres', () => {
  assert.equal(safeNextPath('/offres?statut=retenue'), '/offres?statut=retenue');
  assert.equal(safeNextPath('/offres/12#haut'), '/offres/12#haut');
});

test('safeNextPath refuse tout ce qui peut quitter le site', () => {
  for (const value of ['//evil.test', '/\\evil.test', 'https://evil.test', 'http:evil', 'javascript:alert(1)', 'offres', '', '/a\nb', '/a\u0000b', '/a\\b']) {
    assert.equal(safeNextPath(value), '/', value);
  }
  assert.equal(safeNextPath(null), '/');
  assert.equal(safeNextPath(undefined), '/');
});

test('safeNextPath refuse la page de connexion', () => {
  for (const value of ['/connexion', '/connexion?suite=/offres', '/connexion/', '/connexion#x']) {
    assert.equal(safeNextPath(value), '/', value);
  }
  assert.equal(safeNextPath('/connexions'), '/connexions');
});

test('loginUrl encode le chemin demandé', () => {
  assert.equal(loginUrl('/offres?statut=retenue'), '/connexion?suite=%2Foffres%3Fstatut%3Dretenue');
  assert.equal(loginUrl('/'), '/connexion');
  assert.equal(loginUrl('//evil.test'), '/connexion');
});
