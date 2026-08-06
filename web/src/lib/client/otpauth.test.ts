import { describe, expect, it } from 'vitest';
import { parseOtpAuthCode } from './otpauth';

describe('otpauth activation codes', () => {
  it('parses a TOTP URI into an encrypted vault entry draft', () => {
    expect(
      parseOtpAuthCode(
        'otpauth://totp/Example%3Aalice%40example.com?secret=jbswy3dpehpK3PXP&issuer=Example&algorithm=SHA256&digits=8&period=60'
      )
    ).toEqual({
      issuer: 'Example',
      account: 'alice@example.com',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA-256',
      digits: 8,
      period: 60
    });
  });

  it('accepts a raw Base32 activation secret with fallback labels', () => {
    expect(parseOtpAuthCode('jbswy3dpehpK3PXP', { issuer: 'Example', account: 'alice' })).toMatchObject({
      issuer: 'Example',
      account: 'alice',
      secret: 'JBSWY3DPEHPK3PXP',
      algorithm: 'SHA-1',
      digits: 6,
      period: 30
    });
  });

  it('rejects non-TOTP activation codes', () => {
    expect(() => parseOtpAuthCode('otpauth://hotp/Example:alice?secret=JBSWY3DPEHPK3PXP')).toThrow(
      'Only TOTP activation codes are supported'
    );
  });
});
