import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLICATION_STATUSES, ValidationError, validId, optionalId, validText, validDate, validUrl, validChoice,
} from './validate.js';

const rejects = (fn) => assert.throws(fn, ValidationError);

test('validUrl : http(s) accepté, le reste rejeté', () => {
  assert.equal(validUrl('https://example.com/a?b=1', 'Lien'), 'https://example.com/a?b=1');
  assert.equal(validUrl('http://example.com', 'Lien'), 'http://example.com');
  assert.equal(validUrl('  ', 'Lien'), null);
  for (const bad of ['javascript:alert(1)', 'JaVaScript:alert(1)', 'data:text/html,<b>x</b>', 'example.com', 'ftp://example.com']) {
    rejects(() => validUrl(bad, 'Lien'));
  }
});

test('validDate : ISO valide, calendrier et format stricts', () => {
  assert.equal(validDate('2026-02-28', 'Date'), '2026-02-28');
  assert.equal(validDate('', 'Date'), null);
  for (const bad of ['2026-02-30', '20/11/2026', '2026-13-01', '2026-1-1', 'abc']) rejects(() => validDate(bad, 'Date'));
  rejects(() => validDate('', 'Date', { required: true }));
});

test('validChoice : statut inconnu rejeté', () => {
  assert.equal(validChoice('envoyee', APPLICATION_STATUSES, 'Statut'), 'envoyee');
  rejects(() => validChoice('inconnu', APPLICATION_STATUSES, 'Statut'));
  rejects(() => validChoice(undefined, APPLICATION_STATUSES, 'Statut'));
});

test('validId : entiers strictement positifs seulement', () => {
  assert.equal(validId('12'), 12);
  assert.equal(validId(7), 7);
  for (const bad of [0, '0', -1, '-3', 'abc', '1.5', '1e3', '', null, undefined]) rejects(() => validId(bad));
  assert.equal(optionalId('', 'Id'), null);
  rejects(() => optionalId('abc', 'Id'));
});

test('validText : trop long rejeté, vide → null', () => {
  assert.equal(validText('  salut ', 'Texte'), 'salut');
  assert.equal(validText('   ', 'Texte'), null);
  assert.equal(validText('a'.repeat(200), 'Texte'), 'a'.repeat(200));
  rejects(() => validText('a'.repeat(201), 'Texte'));
  rejects(() => validText('a'.repeat(11), 'Texte', 10));
  rejects(() => validText('', 'Texte', 10, { required: true }));
});
