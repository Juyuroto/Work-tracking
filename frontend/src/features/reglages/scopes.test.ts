import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_SCOPES, READ_SCOPES, SCOPE_LABELS, toggleScope, tokenBody, validateToken } from './scopes.ts';

test('chaque droit du contrat a un libellé', () => {
  assert.deepEqual(Object.keys(SCOPE_LABELS).sort(), [...ALL_SCOPES].sort());
});

test('toggleScope garde l’ordre canonique et ne mute pas la sélection', () => {
  const selected = ['profile:read', 'offers:read'] as const;
  const next = toggleScope([...selected], 'runs:write', true);
  assert.deepEqual(next, ['offers:read', 'profile:read', 'runs:write']);
  assert.deepEqual(toggleScope(next, 'offers:read', false), ['profile:read', 'runs:write']);
  assert.equal(selected.length, 2);
});

test('tokenBody nettoie le nom et trie les droits', () => {
  assert.deepEqual(tokenBody('  agent VPS ', ['runs:write', 'offers:read']), { name: 'agent VPS', scopes: ['offers:read', 'runs:write'] });
});

test('validateToken exige un nom et au moins un droit', () => {
  assert.deepEqual(Object.keys(validateToken(' ', [])).sort(), ['name', 'scopes']);
  assert.deepEqual(validateToken('agent', ['offers:read']), {});
});

test('READ_SCOPES ne contient que des droits de lecture', () => {
  assert.ok(READ_SCOPES.length > 0);
  assert.ok(READ_SCOPES.every((scope) => scope.endsWith(':read') && ALL_SCOPES.includes(scope)));
});
