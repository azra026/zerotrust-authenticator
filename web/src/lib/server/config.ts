import { env } from '$env/dynamic/private';

export interface AppConfig {
  mongodbUri: string;
  mongodbDb: string;
  checkpointMongoUri: string;
  checkpointMongoDb: string;
  dataEncryptionKey: string;
  oauthEnabled: boolean;
  sessionSecret: string;
  cookieSecure: boolean;
  vaultMaxBytes: number;
  oauthRedirectUri: string;
  googleClientId: string;
  googleClientSecret: string;
}

const PLACEHOLDER_SESSION_SECRETS = new Set([
  'replace-with-at-least-32-random-characters',
  'development-only-session-secret'
]);

function isStrongSessionSecret(value: string): boolean {
  return (
    Buffer.byteLength(value, 'utf8') >= 32 &&
    !PLACEHOLDER_SESSION_SECRETS.has(value) &&
    new Set(value).size >= 16
  );
}

export function getConfig(): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const sessionSecret = env.SESSION_SECRET?.trim() ?? '';
  const googleOAuthValues = [env.OAUTH_REDIRECT_URI, env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET];
  const oauthEnabled = googleOAuthValues.every((value) => Boolean(value));
  const partiallyConfiguredOAuth = Boolean(env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET) && !oauthEnabled;

  if (!isStrongSessionSecret(sessionSecret)) {
    throw new Error('SESSION_SECRET must be at least 32 bytes of non-placeholder entropy in every environment');
  }
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (!env.DATA_ENCRYPTION_KEY) throw new Error('DATA_ENCRYPTION_KEY is required');
  const configuredCheckpointUri = env.MONGODB_CHECKPOINT_URI?.trim();
  const checkpointMongoUri = configuredCheckpointUri || env.MONGODB_URI;
  if (nodeEnv === 'production' && !configuredCheckpointUri) {
    throw new Error('MONGODB_CHECKPOINT_URI must point to a separately privileged integrity store in production');
  }
  const vaultMaxBytes = Number(env.VAULT_MAX_BYTES ?? 65536);
  if (!Number.isSafeInteger(vaultMaxBytes) || vaultMaxBytes < 1024) {
    throw new Error('VAULT_MAX_BYTES must be a safe integer of at least 1024 bytes');
  }
  const cookieSecure = env.COOKIE_SECURE === 'true';
  if (nodeEnv === 'production' && !cookieSecure) {
    throw new Error('COOKIE_SECURE must be true in production');
  }
  if (partiallyConfiguredOAuth) {
    throw new Error('OAUTH_REDIRECT_URI, GOOGLE_CLIENT_ID, and GOOGLE_CLIENT_SECRET must all be configured for Google authentication');
  }

  return {
    mongodbUri: env.MONGODB_URI ?? '',
    mongodbDb: env.MONGODB_DB ?? 'zerotrust_authenticator',
    checkpointMongoUri,
    checkpointMongoDb: env.MONGODB_CHECKPOINT_DB ?? 'zerotrust_authenticator_integrity',
    dataEncryptionKey: env.DATA_ENCRYPTION_KEY,
    oauthEnabled,
    sessionSecret,
    cookieSecure,
    vaultMaxBytes,
    oauthRedirectUri: env.OAUTH_REDIRECT_URI ?? '',
    googleClientId: env.GOOGLE_CLIENT_ID ?? '',
    googleClientSecret: env.GOOGLE_CLIENT_SECRET ?? ''
  };
}
