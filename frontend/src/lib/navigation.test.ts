import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHEET_LINKS, TAB_LINKS, isActive, isAnyActive } from './navigation.ts';

test('isActive distingue l’accueil et les sous-pages', () => {
  assert.equal(isActive('/', '/'), true);
  assert.equal(isActive('/offres', '/'), false);
  assert.equal(isActive('/candidatures/12', '/candidatures'), true);
  assert.equal(isActive('/candidaturesx', '/candidatures'), false);
});

test('la barre du bas a 4 onglets et la feuille « Plus » le reste', () => {
  assert.equal(TAB_LINKS.length, 4);
  assert.equal(SHEET_LINKS.length, 5);
  assert.equal(isAnyActive('/plateformes', SHEET_LINKS), true);
  assert.equal(isAnyActive('/reglages', SHEET_LINKS), true);
  assert.equal(isAnyActive('/offres', SHEET_LINKS), false);
});
