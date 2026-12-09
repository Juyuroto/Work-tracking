import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCsp } from './csp.ts';

test('la CSP est stricte : nonce, pas d’unsafe-inline, pas d’unsafe-eval en production', () => {
  const csp = buildCsp('abc123', false);
  assert.ok(csp.includes("script-src 'self' 'nonce-abc123' 'strict-dynamic'"));
  assert.ok(csp.includes("style-src 'self' 'nonce-abc123'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(!csp.includes('unsafe-inline'));
  assert.ok(!csp.includes('unsafe-eval'));
});

test('en développement : unsafe-eval et styles inline sans nonce pour les outils de Next', () => {
  const csp = buildCsp('abc123', true);
  assert.ok(csp.includes("'unsafe-eval'"));
  assert.ok(csp.includes("style-src 'self' 'unsafe-inline'"));
  assert.ok(!csp.includes("style-src 'self' 'nonce-"));
});
