# ZeroTrust Authenticator

An open-source, client-encrypted TOTP authenticator with optional synchronization across trusted devices.

The application is designed so that vault plaintext and recovery material stay on trusted clients. MongoDB is the only application database and stores application-layer encrypted records. Google OAuth users may also mirror their encrypted vault in private Google Drive app data.

## Development

Requirements: Node.js 24+ and pnpm 11+.

```sh
pnpm install
cp .env.example .env
# Generate a strong session secret before starting.
openssl rand -base64 32
pnpm dev
```

The web application runs at `http://localhost:5173` by default.

The project uses `@sveltejs/adapter-auto` for platform builds. Vercel, Cloudflare Pages, and Netlify select their adapters from the platform environment; use `pnpm build:node` for a local production build or the Docker deployment. Cloudflare Workers deployments should use an explicit Cloudflare adapter configuration.

## Netlify deployment

For the monorepo Netlify site, leave the base directory at the repository root and set the package directory to `web`. The included `netlify.toml` uses `pnpm --filter authenticator-web build` and publishes `web/build`. Configure the required application secrets from `.env.example` in Netlify's environment-variable settings; Netlify provides HTTPS, so Caddy is not needed for this deployment.

## Container usage

Copy `.env.example` to `.env`, set `APP_DOMAIN` to a DNS name pointing at the host, set strong `SESSION_SECRET` and `DATA_ENCRYPTION_KEY` values, and start the container setup:

```sh
docker compose up --build
```

The Compose setup starts Caddy, the application, the primary MongoDB service, and a separate integrity-checkpoint MongoDB service. Caddy terminates HTTPS and obtains certificates automatically for `APP_DOMAIN`; ports 80 and 443 must be reachable for certificate issuance and renewal. Browse to `https://APP_DOMAIN`; the application port is intentionally not published directly. Production mode requires the separate checkpoint store, a strong session secret, and secure cookies. MongoDB records contain ciphertext and keyed lookup tokens; `DATA_ENCRYPTION_KEY` must remain in the application secret store and must not be placed in MongoDB or committed to source control.

Authentication and OAuth endpoints have in-process per-client rate limits. For multi-instance deployments, keep Caddy in front of every instance and add a shared rate-limit policy at the ingress or load balancer because in-process counters are not shared between instances.

## Key-only authentication

Key authentication is always available without email or password. The client generates a 24-word recovery phrase, derives an Ed25519 keypair from it, and uses challenge-response authentication. Only the public key is sent to the server. The phrase is also used locally to unwrap the encrypted vault key, so losing it means losing access to the vault.

New key identities also deterministically derive an ML-DSA-65 (FIPS 204) signing key from the same recovery credential. Login and registration require both the Ed25519 and ML-DSA signatures over one server challenge. Existing Ed25519-only accounts remain usable and are upgraded after a valid dual-signature login.

Google authentication is optional. The Google button appears only when `OAUTH_REDIRECT_URI`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` are all configured. The initial Google authorization also requests access to the private Drive app-data area used as an optional encrypted mirror. Google accounts do not use a recovery phrase or private key; their vault key is kept in the current browser's IndexedDB. Clearing browser data or using another browser cannot recover that vault.

Google OAuth users must grant Google Drive access before creating a vault. Vault contents are encrypted in the browser, stored as ciphertext in MongoDB, and optionally mirrored to a hidden Google Drive app-data file. The server never receives vault plaintext.

## Security

Please read [SECURITY.md](SECURITY.md) before reporting a vulnerability. Do not open public issues containing secrets, recovery phrases, vault contents, or exploit details.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow and security expectations.
