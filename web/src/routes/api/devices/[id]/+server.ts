import { json } from '@sveltejs/kit';
import { errorResponse, requireUser } from '$lib/server/http';
import { getStorage } from '$lib/server/storage';

export async function DELETE(event) {
  const userId = requireUser(event);
  if (typeof userId !== 'string') return userId;
  const device = await getStorage().revokeDevice(userId, event.params.id);
  if (!device) return errorResponse('Device not found or already revoked', 404);
  return json({ device });
}

