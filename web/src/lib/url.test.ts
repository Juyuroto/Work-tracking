import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeHttpUrl } from './url.ts';

test('safeHttpUrl n’accepte que http et https', () => {
  assert.equal(safeHttpUrl('https://exemple.test/offre?id=1'), 'https://exemple.test/offre?id=1');
  assert.equal(safeHttpUrl('http://exemple.test'), 'http://exemple.test/');
  assert.equal(safeHttpUrl('javascript:alert(1)'), undefined);
  assert.equal(safeHttpUrl('data:text/html,x'), undefined);
  assert.equal(safeHttpUrl('pas une url'), undefined);
});
