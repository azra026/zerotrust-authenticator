import { json } from '@sveltejs/kit';
import { getStorage } from '$lib/server/storage';

export async function GET({ locals }) {
  if (!locals.userId) return json({ user: null });
  const account = await getStorage().getAccountById(locals.userId);
  if (!account) return json({ user: null }, { status: 401 });
  return json({
    user: {
      userId: account.userId,
      email: account.email,
      displayName: account.displayName,
      authProvider: account.authProvider,
      publicKey: account.publicKey
    }
  });
}
