import type { VaultEntry } from '$lib/shared/types';
import { normalizeBase32Secret } from './totp';

export type OtpEntryDraft = Omit<VaultEntry, 'id' | 'createdAt' | 'updatedAt'>;

type ParseFallback = {
  issuer?: string;
  account?: string;
};

function parseAlgorithm(value: string | null): OtpEntryDraft['algorithm'] {
  switch ((value ?? 'SHA1').toUpperCase().replaceAll('-', '')) {
    case 'SHA1':
      return 'SHA-1';
    case 'SHA256':
      return 'SHA-256';
    case 'SHA512':
      return 'SHA-512';
    default:
      throw new Error('Unsupported OTP algorithm');
  }
}

function parseDigits(value: string | null): OtpEntryDraft['digits'] {
  const digits = Number(value ?? 6);
  if (digits !== 6 && digits !== 8) throw new Error('OTP digits must be 6 or 8');
  return digits;
}

function parsePeriod(value: string | null): number {
  const period = Number(value ?? 30);
  if (!Number.isInteger(period) || period < 1 || period > 3600) {
    throw new Error('OTP period must be between 1 and 3600 seconds');
  }
  return period;
}

export function parseOtpAuthCode(input: string, fallback: ParseFallback = {}): OtpEntryDraft {
  const value = input.trim();
  if (!value) throw new Error('Enter an activation code or scan a QR code');

  let issuer = fallback.issuer?.trim() ?? '';
  let account = fallback.account?.trim() ?? '';
  let secret = value;
  let algorithm: OtpEntryDraft['algorithm'] = 'SHA-1';
  let digits: OtpEntryDraft['digits'] = 6;
  let period = 30;

  if (/^otpauth:\/\//i.test(value)) {
    let uri: URL;
    try {
      uri = new URL(value);
    } catch {
      throw new Error('Invalid otpauth activation code');
    }

    if (uri.protocol.toLowerCase() !== 'otpauth:' || uri.hostname.toLowerCase() !== 'totp') {
      throw new Error('Only TOTP activation codes are supported');
    }

    const label = decodeURIComponent(uri.pathname.replace(/^\/+/, ''));
    const separator = label.indexOf(':');
    const labelIssuer = separator >= 0 ? label.slice(0, separator).trim() : '';
    const labelAccount = separator >= 0 ? label.slice(separator + 1).trim() : label.trim();
    issuer = uri.searchParams.get('issuer')?.trim() || labelIssuer || issuer;
    account = labelAccount || account;
    secret = uri.searchParams.get('secret') ?? '';
    algorithm = parseAlgorithm(uri.searchParams.get('algorithm'));
    digits = parseDigits(uri.searchParams.get('digits'));
    period = parsePeriod(uri.searchParams.get('period'));
  }

  secret = normalizeBase32Secret(secret);
  if (!account) account = issuer || 'Authenticator account';

  return { issuer, account, secret, algorithm, digits, period };
}
