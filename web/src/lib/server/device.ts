import { randomUUID } from 'node:crypto';
import { json, type RequestEvent } from '@sveltejs/kit';
import { DEVICE_JSON_BODY_MAX_BYTES, errorResponse, parseJsonBody, requireUser } from '$lib/server/http';
import { getStorage } from '$lib/server/storage';
import type { DeviceRecord } from '$lib/shared/types';

export async function enrollDevice(event: RequestEvent) {
  const userId = requireUser(event);
  if (typeof userId !== 'string') return userId;

  const parsed = await parseJsonBody<{
    deviceId?: string;
    displayName?: string;
    platform?: string;
    publicKey?: string;
    algorithm?: string;
  }>(event.request, DEVICE_JSON_BODY_MAX_BYTES);
  if ('error' in parsed) return parsed.error;
  const body = parsed.body;

  const deviceId = body.deviceId?.trim() || randomUUID();
  const displayName = body.displayName?.trim() || 'Unnamed device';
  const platform = body.platform?.trim() || 'unknown';
  const publicKey = body.publicKey?.trim() ?? '';
  const algorithm = body.algorithm?.trim() || 'ECDH-P256';
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(deviceId)) return errorResponse('Invalid device ID', 400);
  if (displayName.length > 120 || platform.length > 40) return errorResponse('Device metadata is too long', 400);
  if (publicKey.length < 16 || publicKey.length > 8192) return errorResponse('A device public key is required', 400);

  const device: DeviceRecord = {
    deviceId,
    userId,
    displayName,
    platform,
    publicKey,
    algorithm,
    wrappedVaultKey: null,
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
    revokedAt: null,
    approved: false
  };
  const created = await getStorage().createDevice(device);
  if (!created) return errorResponse('A device with that ID already exists', 409);
  return json({ device: created }, { status: 201 });
}
