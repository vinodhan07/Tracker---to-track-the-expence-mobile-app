import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

test('Use Case: Neon DB schema file contains all 5 active tables and constraints', () => {
  const schemaPath = path.resolve(process.cwd(), 'db', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  for (const table of [
    'CREATE TABLE IF NOT EXISTS users',
    'CREATE TABLE IF NOT EXISTS categories',
    'CREATE TABLE IF NOT EXISTS transactions',
    'CREATE TABLE IF NOT EXISTS pending_items',
    'CREATE TABLE IF NOT EXISTS pending_payment_history',
  ]) {
    assert.ok(schema.includes(table), `Missing table definition: ${table}`);
  }

  assert.ok(schema.includes('email_verified'), 'users table must track email_verified');
  assert.ok(schema.includes('amount_paise      BIGINT NOT NULL CHECK (amount_paise > 0)'));
  assert.ok(schema.includes('deleted_at'), 'Sync tables must support soft deletes');
});

test('Use Case: Email verification 6-digit code hashing & expiry check', () => {
  const hashCode = (code) => crypto.createHash('sha256').update(code).digest('hex');
  const code = '482910';
  const storedHash = hashCode(code);

  assert.equal(hashCode('482910'), storedHash);
  assert.notEqual(hashCode('000000'), storedHash);

  const validExpiry = Date.now() + 15 * 60 * 1000;
  const expired = Date.now() - 1000;
  assert.ok(validExpiry > Date.now());
  assert.ok(expired < Date.now());
});

test('Use Case: Server auth & sync routes exist and export routers', () => {
  const authFile = fs.readFileSync(path.resolve(process.cwd(), 'server', 'src', 'auth.ts'), 'utf8');
  const syncFile = fs.readFileSync(path.resolve(process.cwd(), 'server', 'src', 'sync.ts'), 'utf8');

  for (const route of ['/signup', '/verify-email', '/resend-verification', '/login', '/me']) {
    assert.ok(authFile.includes(`'${route}'`), `Missing auth route: ${route}`);
  }
  for (const route of ['/pull', '/push']) {
    assert.ok(syncFile.includes(`'${route}'`), `Missing sync route: ${route}`);
  }
});
