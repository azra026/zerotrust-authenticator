import { json } from '@sveltejs/kit';
import { DEVICE_JSON_BODY_MAX_BYTES, errorResponse, parseJsonBody, requireUser } from '$lib/server/http';
import { getStorage } from '$lib/server/storage';

export async function POST(event) {
  const userId = requireUser(event);
  if (typeof userId !== 'string') return userId;
  const parsed = await parseJsonBody<{ wrappedVaultKey?: string }>(event.request, DEVICE_JSON_BODY_MAX_BYTES);
  if ('error' in parsed) return parsed.error;
  const body = parsed.body;
  const wrappedVaultKey = body.wrappedVaultKey?.trim() ?? null;
  if (wrappedVaultKey && wrappedVaultKey.length > 8192) return errorResponse('Wrapped vault key is too long', 400);
  const device = await getStorage().approveDevice(userId, event.params.id, wrappedVaultKey);
  if (!device) return errorResponse('Pending device not found', 404);
  return json({ device });
}
