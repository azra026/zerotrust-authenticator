import type { EncryptedVaultEnvelope } from '$lib/shared/types';
export { GOOGLE_DRIVE_SCOPE } from '$lib/shared/google';

const driveFileName = 'zero-trust-authenticator-vault.json';
const driveApi = 'https://www.googleapis.com/drive/v3';
const uploadApi = 'https://www.googleapis.com/upload/drive/v3/files';

export type GoogleDriveVault = {
  fileId: string;
  revision: number;
  updatedAt: string;
  envelope: EncryptedVaultEnvelope;
};

type GoogleDrivePayload = {
  format: 'zero-trust-authenticator-drive-v1';
  revision: number;
  updatedAt: string;
  envelope: EncryptedVaultEnvelope;
};

function authorizationHeaders(accessToken: string, contentType?: string): HeadersInit {
  return {
    authorization: `Bearer ${accessToken}`,
    ...(contentType ? { 'content-type': contentType } : {})
  };
}

async function assertResponse(response: Response): Promise<void> {
  if (response.ok) return;
  const detail = await response.text().catch(() => '');
  throw new Error(`Google Drive request failed (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`);
}

async function findVaultFile(accessToken: string): Promise<string | null> {
  const query = `name = '${driveFileName}' and trashed = false`;
  const url = `${driveApi}/files?spaces=appDataFolder&pageSize=1&orderBy=modifiedTime%20desc&fields=files(id,name,modifiedTime)&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: authorizationHeaders(accessToken) });
  await assertResponse(response);
  const result = (await response.json()) as { files?: Array<{ id?: string }> };
  return result.files?.[0]?.id ?? null;
}

export async function readGoogleDriveVault(accessToken: string): Promise<GoogleDriveVault | null> {
  const fileId = await findVaultFile(accessToken);
  if (!fileId) return null;

  const response = await fetch(`${driveApi}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: authorizationHeaders(accessToken)
  });
  await assertResponse(response);
  const payload = (await response.json()) as Partial<GoogleDrivePayload>;
  if (
    payload.format !== 'zero-trust-authenticator-drive-v1' ||
    typeof payload.revision !== 'number' ||
    typeof payload.updatedAt !== 'string' ||
    !payload.envelope
  ) {
    throw new Error('The Google Drive vault file is invalid');
  }

  return { fileId, revision: payload.revision, updatedAt: payload.updatedAt, envelope: payload.envelope };
}

function payloadBody(envelope: EncryptedVaultEnvelope, revision: number): { body: string; updatedAt: string } {
  const updatedAt = new Date().toISOString();
  const payload: GoogleDrivePayload = {
    format: 'zero-trust-authenticator-drive-v1',
    revision,
    updatedAt,
    envelope
  };
  return { body: JSON.stringify(payload), updatedAt };
}

async function createGoogleDriveVault(
  accessToken: string,
  envelope: EncryptedVaultEnvelope,
  revision: number
): Promise<GoogleDriveVault> {
  const boundary = `zta-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name: driveFileName, parents: ['appDataFolder'], mimeType: 'application/json' });
  const payload = payloadBody(envelope, revision);
  const body = [
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${payload.body}\r\n`,
    `--${boundary}--`
  ].join('');
  const response = await fetch(`${uploadApi}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: authorizationHeaders(accessToken, `multipart/related; boundary=${boundary}`),
    body
  });
  await assertResponse(response);
  const result = (await response.json()) as { id?: string };
  if (!result.id) throw new Error('Google Drive did not return a vault file id');
  return { fileId: result.id, revision, updatedAt: payload.updatedAt, envelope };
}

export async function writeGoogleDriveVault(
  accessToken: string,
  fileId: string | null,
  envelope: EncryptedVaultEnvelope,
  revision: number
): Promise<GoogleDriveVault> {
  if (!fileId) return createGoogleDriveVault(accessToken, envelope, revision);

  const payload = payloadBody(envelope, revision);
  const response = await fetch(`${uploadApi}/${encodeURIComponent(fileId)}?uploadType=media&fields=id`, {
    method: 'PATCH',
    headers: authorizationHeaders(accessToken, 'application/json'),
    body: payload.body
  });
  await assertResponse(response);
  return { fileId, revision, updatedAt: payload.updatedAt, envelope };
}
