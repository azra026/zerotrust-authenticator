import { describe, expect, it } from 'vitest';
import {
  formatVaultRevision,
  isValidVaultRevision,
  parseVaultRevisionHeader,
  parseVaultRevisionHeaders,
  VAULT_REVISION_FALLBACK_HEADER
} from './vault-revision';

describe('vault revision headers', () => {
  it('accepts safe non-negative integer revisions', () => {
    expect(isValidVaultRevision(0)).toBe(true);
    expect(isValidVaultRevision(12)).toBe(true);
    expect(formatVaultRevision(12)).toBe('12');
  });

  it('rejects invalid revisions before a request is sent', () => {
    expect(isValidVaultRevision(-1)).toBe(false);
    expect(isValidVaultRevision(1.5)).toBe(false);
    expect(isValidVaultRevision(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
    expect(() => formatVaultRevision(undefined)).toThrow('invalid vault revision');
  });

  it('parses quoted and unquoted numeric If-Match values', () => {
    expect(parseVaultRevisionHeader('"7"')).toBe(7);
    expect(parseVaultRevisionHeader(' 7 ')).toBe(7);
    expect(parseVaultRevisionHeader('')).toBeNull();
    expect(parseVaultRevisionHeader('1.0')).toBeNull();
    expect(parseVaultRevisionHeader('W/"7"')).toBeNull();
  });

  it('uses the fallback header only when If-Match is absent', () => {
    const fallbackHeaders = new Headers({ [VAULT_REVISION_FALLBACK_HEADER]: '4' });
    expect(parseVaultRevisionHeaders(fallbackHeaders)).toBe(4);

    const standardHeaders = new Headers({ 'if-match': '3', [VAULT_REVISION_FALLBACK_HEADER]: '4' });
    expect(parseVaultRevisionHeaders(standardHeaders)).toBe(3);
  });

  it('fails closed when If-Match is malformed even if the fallback is valid', () => {
    const headers = new Headers({ 'if-match': 'not-a-revision', [VAULT_REVISION_FALLBACK_HEADER]: '4' });
    expect(parseVaultRevisionHeaders(headers)).toBeNull();
  });
});
