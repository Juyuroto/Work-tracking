import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_PERIOD, formToProfile, profileToForm, unplacedErrors, validateForm } from './form.ts';
import type { Profile } from '../../lib/api/types.ts';

const profile: Profile = {
  recherche: [
    { type: 'stage', debut: '2027-04', fin: '2027-07' },
    { type: 'alternance', debut: '2027-09', commentaire: '3e année' },
  ],
  domaines: ['DevOps'],
  technos_plus: ['Linux', 'Docker'],
  lieux: { prioritaires: ['Bordeaux'], remote_accepte: true, ailleurs: 'score ≥ 85' },
  exclusions: ['support N1'],
  entreprises_cibles: [],
  entreprises_exclues: ['Acme'],
  score_min_notification: 80,
};

test('profileToForm puis formToProfile redonne le profil d’origine', () => {
  assert.deepEqual(formToProfile(profileToForm(profile)), profile);
});

test('profileToForm remplit les champs optionnels absents par des chaînes vides', () => {
  const form = profileToForm({ ...profile, lieux: { prioritaires: [], remote_accepte: false } });
  assert.equal(form.ailleurs, '');
  assert.equal(form.recherche[1]?.fin, '');
  assert.equal(form.scoreMin, '80');
});

test('formToProfile omet les champs vides, nettoie les listes et convertit le seuil', () => {
  const form = profileToForm(profile);
  form.recherche = [{ ...EMPTY_PERIOD, type: 'alternance', debut: ' 2027-09 ' }];
  form.domaines = [' Réseau ', '', '   '];
  form.ailleurs = '  ';
  form.scoreMin = '65';
  const result = formToProfile(form);
  assert.deepEqual(result.recherche, [{ type: 'alternance', debut: '2027-09' }]);
  assert.deepEqual(result.domaines, ['Réseau']);
  assert.deepEqual(result.lieux, { prioritaires: ['Bordeaux'], remote_accepte: true });
  assert.equal(result.score_min_notification, 65);
});

test('validateForm signale début manquant ou mal formé, fin avant début et seuil invalide', () => {
  const form = profileToForm(profile);
  assert.deepEqual(validateForm(form), {});
  form.recherche = [
    { ...EMPTY_PERIOD },
    { ...EMPTY_PERIOD, debut: '2027-13' },
    { ...EMPTY_PERIOD, debut: '2027-05', fin: '2027-01' },
    { ...EMPTY_PERIOD, debut: '2027-05', fin: 'x' },
  ];
  form.scoreMin = '101';
  assert.deepEqual(Object.keys(validateForm(form)).sort(), [
    'recherche.0.debut',
    'recherche.1.debut',
    'recherche.2.fin',
    'recherche.3.fin',
    'score_min_notification',
  ]);
  form.scoreMin = '';
  assert.ok(validateForm(form).score_min_notification);
  form.scoreMin = '7.5';
  assert.ok(validateForm(form).score_min_notification);
});

test('unplacedErrors garde les erreurs sans champ correspondant dans le formulaire', () => {
  const errors = {
    'recherche.0.debut': 'a',
    'domaines.3': 'b',
    'lieux.prioritaires': 'c',
    'lieux.remote_accepte': 'd',
    score_min_notification: 'e',
    'recherche.1': 'objet entier',
    inconnu: 'f',
  };
  assert.deepEqual(unplacedErrors(errors), ['recherche.1 : objet entier', 'inconnu : f']);
});
