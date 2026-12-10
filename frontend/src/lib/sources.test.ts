import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sourceLabel } from './sources.ts';

test('sourceLabel donne le libellé lisible des sources connues', () => {
  assert.equal(sourceLabel('labonnealternance'), 'La bonne alternance');
  assert.equal(sourceLabel('france_travail'), 'France Travail');
  assert.equal(sourceLabel('wttj'), 'Welcome to the Jungle');
  assert.equal(sourceLabel('hellowork'), 'HelloWork');
  assert.equal(sourceLabel('apec'), 'APEC');
  assert.equal(sourceLabel('site_entreprise'), 'Site de l’entreprise');
});

test('sourceLabel rend une valeur inconnue telle quelle et une valeur vide en chaîne vide', () => {
  assert.equal(sourceLabel('autre'), 'autre');
  assert.equal(sourceLabel('constructor'), 'constructor');
  assert.equal(sourceLabel(''), '');
  assert.equal(sourceLabel(null), '');
  assert.equal(sourceLabel(undefined), '');
});
