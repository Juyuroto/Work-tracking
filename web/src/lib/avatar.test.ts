import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avatarIndex, avatarInitial } from './avatar.ts';

test('avatarIndex est déterministe et insensible à la casse et aux espaces', () => {
  assert.equal(avatarIndex('Acme'), avatarIndex('  acme '));
  assert.equal(avatarIndex('Acme'), avatarIndex('Acme'));
});

test('avatarIndex reste entre 0 et 7', () => {
  for (const name of ['', 'a', 'Zébulon SAS', 'Société Générale', '日本']) {
    const index = avatarIndex(name);
    assert.ok(index >= 0 && index <= 7);
  }
});

test('avatarIndex somme les codes UTF-16', () => {
  assert.equal(avatarIndex('ab'), (97 + 98) % 8);
});

test('avatarInitial', () => {
  assert.equal(avatarInitial('acme'), 'A');
  assert.equal(avatarInitial('  « élan »'), 'É');
  assert.equal(avatarInitial('42 Lab'), '4');
  assert.equal(avatarInitial('---'), '?');
  assert.equal(avatarInitial(''), '?');
});
