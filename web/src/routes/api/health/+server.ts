import { json } from '@sveltejs/kit';
import { getConfig } from '$lib/server/config';

export function GET() {
  const config = getConfig();
  return json({
    status: 'ok',
    storage: 'mongodb',
    oauthEnabled: config.oauthEnabled,
    googleClientId: config.oauthEnabled ? config.googleClientId : undefined
  });
}
