import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../../lib/api/errors.ts';
import { loginErrorMessage } from './login.ts';

test('un 401 donne un message générique qui ne dit pas quel champ est faux', () => {
  assert.equal(loginErrorMessage(new ApiError(401, 'Unauthorized', 'mot de passe invalide')), 'Identifiants incorrects.');
});

test('un 429 donne le délai', () => {
  assert.equal(loginErrorMessage(new ApiError(429, 'Too Many Requests', undefined, {}, 17)), 'Trop de requêtes. Réessayez dans 17 s.');
});
