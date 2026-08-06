import { createHash } from 'node:crypto';
import { json } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';
import { errorResponse, parseJsonBody, requireUser } from '$lib/server/http';
import { getStorage } from '$lib/server/storage';
import { isValidEnvelope } from '$lib/server/storage/validation';
import type { EncryptedVaultEnvelope } from '$lib/shared/types';
import { parseVaultRevisionHeaders } from '$lib/shared/vault-revision';
import type { RequestEvent } from '@sveltejs/kit';

function serverHash(envelope: EncryptedVaultEnvelope): string {
  return createHash('sha256').update(JSON.stringify(envelope)).digest('hex');
}

async function requireVaultUser(event: RequestEvent): Promise<string | Response> {
  const userId = requireUser(event);
  if (typeof userId !== 'string') return userId;

  const account = await getStorage().getAccountById(userId);
  if (!account) return errorResponse('Authentication required', 401);
  return userId;
}

export async function GET(event) {
  const userId = await requireVaultUser(event);
  if (typeof userId !== 'string') return userId;
  const vault = await getStorage().getVault(userId);
  return json({ vault });
}

export async function PUT(event) {
  const userId = await requireVaultUser(event);
  if (typeof userId !== 'string') return userId;

  const parsed = await parseJsonBody<{ envelope?: unknown }>(event.request, getConfig().vaultMaxBytes);
  if ('error' in parsed) return parsed.error;
  const body = parsed.body;

  if (!isValidEnvelope(body.envelope)) return errorResponse('Invalid encrypted vault envelope', 422);

  const expectedRevision = parseVaultRevisionHeaders(event.request.headers);
  if (expectedRevision === null) {
    return errorResponse('If-Match or X-Vault-Revision must contain the expected vault revision', 428);
  }

  const envelope = body.envelope;
  const record = await getStorage().putVault(userId, expectedRevision, envelope, serverHash(envelope));
  if (!record) {
    const latest = await getStorage().getVault(userId);
    return json({ error: 'Vault revision conflict', currentRevision: latest?.revision ?? 0 }, { status: 409 });
  }

  return json({ revision: record.revision, contentHash: record.contentHash, updatedAt: record.updatedAt });
}
