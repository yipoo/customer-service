import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, passwordStrength } from '../passwords.js';

test('hash + verify roundtrip', async () => {
  const h = await hashPassword('correct-horse-battery');
  assert.ok(h.length > 10);
  assert.equal(await verifyPassword(h, 'correct-horse-battery'), true);
  assert.equal(await verifyPassword(h, 'wrong'), false);
});

test('password strength score', () => {
  assert.ok(passwordStrength('abc') < 40);
  assert.ok(passwordStrength('Abcdef12') >= 60);
  assert.ok(passwordStrength('Abcdef12!@#$') >= 95);
});
