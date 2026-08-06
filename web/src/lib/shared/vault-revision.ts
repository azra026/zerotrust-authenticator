export const VAULT_REVISION_FALLBACK_HEADER = 'x-vault-revision';

export function isValidVaultRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function formatVaultRevision(value: unknown): string {
  if (!isValidVaultRevision(value)) {
    throw new Error('Unable to save the encrypted vault: invalid vault revision');
  }

  return String(value);
}

export function parseVaultRevisionHeader(value: string | null): number | null {
  if (value === null) return null;

  const normalized = value.replaceAll('"', '').trim();
  if (!/^\d+$/.test(normalized)) return null;

  const revision = Number(normalized);
  return isValidVaultRevision(revision) ? revision : null;
}

export function parseVaultRevisionHeaders(headers: { get(name: string): string | null }): number | null {
  const ifMatch = headers.get('if-match');
  const revisionHeader = ifMatch ?? headers.get(VAULT_REVISION_FALLBACK_HEADER);
  return parseVaultRevisionHeader(revisionHeader);
}
