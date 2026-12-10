import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRecap } from './recap.ts';

test('parseRecap isole le libellé en début de ligne', () => {
  assert.deepEqual(parseRecap('Missions : développer une API\nProfil: Bac+5'), [
    { label: 'Missions :', text: 'développer une API' },
    { label: 'Profil:', text: 'Bac+5' },
  ]);
});

test('parseRecap laisse telle quelle une ligne sans libellé court', () => {
  const long = 'Une très longue phrase sans rapport avec un libellé: suite';
  assert.deepEqual(parseRecap(`Bonjour. Voici: ok\n${long}`), [
    { label: '', text: 'Bonjour. Voici: ok' },
    { label: '', text: long },
  ]);
});

test('parseRecap ne prend pas une heure ou une URL pour un libellé', () => {
  assert.deepEqual(parseRecap('10:30 rendez-vous\nhttps://exemple.fr'), [
    { label: '', text: '10:30 rendez-vous' },
    { label: '', text: 'https://exemple.fr' },
  ]);
});

test('parseRecap ignore les lignes vides', () => {
  assert.deepEqual(parseRecap('\n\n  \n'), []);
});
