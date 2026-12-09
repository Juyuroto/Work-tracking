import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, errorMessage, errorsUnder, isApiError, parseProblem } from './errors.ts';

test('parseProblem lit un 422 avec ses champs en chemin pointé', () => {
  const error = parseProblem(422, {
    title: 'Unprocessable Entity',
    status: 422,
    errors: [
      { field: 'recherche.0.debut', message: 'format invalide' },
      { field: 'recherche.0.debut', message: 'doublon ignoré' },
      { field: 'score_min_notification', message: 'trop grand' },
      { field: 12, message: 'ignoré' },
    ],
  });
  assert.equal(error.status, 422);
  assert.deepEqual(error.fields, {
    'recherche.0.debut': 'format invalide',
    score_min_notification: 'trop grand',
  });
});

test('parseProblem tolère un corps absent ou non JSON', () => {
  for (const body of [undefined, null, 'Bad Gateway', 42, []]) {
    const error = parseProblem(502, body);
    assert.equal(error.status, 502);
    assert.equal(error.message, 'HTTP 502');
    assert.deepEqual(error.fields, {});
  }
});

test('parseProblem lit Retry-After en secondes et ignore les valeurs invalides', () => {
  assert.equal(parseProblem(429, {}, '42').retryAfter, 42);
  assert.equal(parseProblem(429, {}, 'bientôt').retryAfter, undefined);
  assert.equal(parseProblem(429, {}, '0').retryAfter, undefined);
  assert.equal(parseProblem(429, {}, null).retryAfter, undefined);
});

test('errorsUnder regroupe le champ et ses éléments', () => {
  const errors = { domaines: 'liste', 'domaines.2': 'vide', 'domaines.10': 'long', technos_plus: 'autre', 'domainesX.1': 'non' };
  assert.deepEqual(errorsUnder(errors, 'domaines'), ['liste', 'vide', 'long']);
});

test('errorMessage donne un message français sans détail interne', () => {
  assert.equal(errorMessage(new ApiError(429, 'Too Many', undefined, {}, 30)), 'Trop de requêtes. Réessayez dans 30 s.');
  assert.equal(errorMessage(new ApiError(429, 'Too Many')), 'Trop de requêtes. Réessayez dans un instant.');
  assert.equal(errorMessage(new ApiError(500, 'Internal', 'panic: stack')), 'Erreur du serveur. Réessayez plus tard.');
  assert.equal(errorMessage(new ApiError(409, 'Conflict', 'Offre déjà traitée')), 'Offre déjà traitée');
  assert.equal(errorMessage(new ApiError(409, 'Conflict')), 'Conflict');
  assert.equal(errorMessage(new TypeError('fetch failed')), 'Une erreur est survenue. Réessayez.');
});

test('isApiError reconnaît l’erreur même venant d’une autre instance du module', () => {
  class OtherApiError extends Error {
    status = 401;
    fields = {};
    constructor() {
      super('x');
      this.name = 'ApiError';
    }
  }
  assert.equal(isApiError(new ApiError(401, 'x')), true);
  assert.equal(isApiError(new OtherApiError()), true);
  assert.equal(isApiError(new Error('x')), false);
  const withoutFields = new Error('x');
  withoutFields.name = 'ApiError';
  Object.assign(withoutFields, { status: 400 });
  assert.equal(isApiError(withoutFields), false);
  assert.equal(isApiError('ApiError'), false);
  assert.equal(errorMessage(new OtherApiError()), 'Votre session a expiré. Reconnectez-vous.');
});
