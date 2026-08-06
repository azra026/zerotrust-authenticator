import { json } from '@sveltejs/kit';
import { requireUser } from '$lib/server/http';
import { getStorage } from '$lib/server/storage';

export async function GET(event) {
  const userId = requireUser(event);
  if (typeof userId !== 'string') return userId;
  return json({ devices: await getStorage().listDevices(userId) });
}

export async function POST() {
  return new Response('Use /api/devices/enroll', { status: 308, headers: { location: '/api/devices/enroll' } });
}
