import { enrollDevice } from '$lib/server/device';

export async function POST(event) {
  return enrollDevice(event);
}

