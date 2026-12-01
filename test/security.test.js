import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { isSafeFile, assertSafePath, sanitizeContent } from '../src/context/security-filter.js';

describe('Security & Privacy Filters', () => {
  it('should block sensitive credential files', () => {
    assert.equal(isSafeFile('.env'), false);
    assert.equal(isSafeFile('.env.production'), false);
    assert.equal(isSafeFile('server.key'), false);
    assert.equal(isSafeFile('cert.pem'), false);
    assert.equal(isSafeFile('id_rsa'), false);
    assert.equal(isSafeFile('credentials.json'), false);
    assert.equal(isSafeFile('service-account-key.json'), false);

    assert.equal(isSafeFile('index.js'), true);
    assert.equal(isSafeFile('src/auth/service.ts'), true);
    assert.equal(isSafeFile('.env.example'), true);
  });

  it('should prevent directory traversal outside project root', () => {
    const dummyRoot = '/dummy/project';

    assert.throws(() => {
      assertSafePath(dummyRoot, '../../etc/passwd');
    }, /Security violation/);

    assert.throws(() => {
      assertSafePath(dummyRoot, '/outside/arbitrary/file');
    }, /Security violation/);

    assert.throws(() => {
      assertSafePath(dummyRoot, '.env');
    }, /Security violation/);
  });

  it('should sanitize and redact secrets in text', () => {
    const raw = 'const apiKey = "gsk_1234567890abcdef1234567890abcdef";';
    const sanitized = sanitizeContent(raw);
    assert.ok(!sanitized.includes('gsk_1234567890abcdef1234567890abcdef'));
    assert.ok(sanitized.includes('[REDACTED_SECRET]'));
  });
});
