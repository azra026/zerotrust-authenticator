import { describe, expect, it } from 'vitest';
import { generateTotpCode } from './totp';

describe('TOTP', () => {
  it('matches the RFC 6238 SHA-1 test vector', async () => {
    await expect(
      generateTotpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', {
        algorithm: 'SHA-1',
        digits: 8,
        period: 30,
        now: 59_000
      })
    ).resolves.toBe('94287082');
  });

  it('supports six-digit codes and non-default periods', async () => {
    const code = await generateTotpCode('JBSWY3DPEHPK3PXP', { now: 90_000, period: 45 });
    expect(code).toMatch(/^\d{6}$/);
  });
});

