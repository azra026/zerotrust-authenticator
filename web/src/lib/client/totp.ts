const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function normalizeBase32Secret(value: string): string {
  const normalized = value.toUpperCase().replace(/[\s=-]/g, '');
  if (!normalized || [...normalized].some((character) => !alphabet.includes(character))) {
    throw new Error('Invalid Base32 secret');
  }
  return normalized;
}

function decodeBase32(value: string): Uint8Array {
  const normalized = normalizeBase32Secret(value);
  let bits = '';
  for (const character of normalized) {
    const index = alphabet.indexOf(character);
    if (index < 0) throw new Error('Invalid Base32 secret');
    bits += index.toString(2).padStart(5, '0');
  }

  const bytes = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Uint8Array.from(bytes);
}

export async function generateTotpCode(
  secret: string,
  options: { algorithm?: 'SHA-1' | 'SHA-256' | 'SHA-512'; digits?: 6 | 8; period?: number; now?: number } = {}
): Promise<string> {
  const algorithm = options.algorithm ?? 'SHA-1';
  const digits = options.digits ?? 6;
  const period = options.period ?? 30;
  const counter = Math.floor((options.now ?? Date.now()) / 1000 / period);
  const counterBytes = new ArrayBuffer(8);
  new DataView(counterBytes).setBigUint64(0, BigInt(counter));
  const secretBytes = decodeBase32(secret);
  const key = await crypto.subtle.importKey('raw', new Uint8Array(secretBytes).buffer, { name: 'HMAC', hash: algorithm }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, counterBytes));
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, '0');
}
