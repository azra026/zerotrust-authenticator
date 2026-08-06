# Security Policy

Do not report security vulnerabilities in public issues. Email [hello@azralabs.tech](mailto:hello@azralabs.tech) with reproduction steps, affected versions, and impact. Do not include real vault data, tokens, passwords, or recovery phrases.

Until a release policy is published, assume the latest default branch is the supported development version. Security fixes should include regression tests and avoid exposing sensitive data in logs or error responses.

## Database protection

MongoDB is application-layer encrypted. Sensitive account, device, timestamp, vault-envelope, and hash fields are stored as AES-256-GCM ciphertext. MongoDB lookup values are keyed HMACs rather than plaintext identifiers.

`DATA_ENCRYPTION_KEY` is the application root key. It must be supplied through the application secret store, never stored in MongoDB, never committed to source control, and never shared with read-only database viewers. Losing this key makes encrypted records unrecoverable; rotating it requires a controlled data migration.

New MongoDB ciphertext is authenticated with field context (AES-GCM additional authenticated data), and account, vault, device, session, and checkpoint records have mandatory keyed record MACs. Ordinary reads fail closed when a MAC is missing or invalid. Records from the earlier encrypted schema are re-wrapped only when all encrypted fields are identified as legacy and their lookup bindings validate.

Vault revisions are checked against a separately configured checkpoint MongoDB database. Production deployments must give the application only the required checkpoint permissions and keep that store outside the primary database writer's trust boundary; otherwise a database administrator who can rewrite both stores can still defeat rollback detection.

Authentication challenges are persisted and atomically consumed, sessions are opaque server-side records that can be revoked on logout, JSON request bodies are bounded before parsing, and authentication endpoints use per-process rate limits. Keep the application behind the bundled Caddy HTTPS proxy; do not expose the application port directly to the Internet.

## Authentication algorithms

Key authentication is hybrid: Ed25519 remains the classical compatibility signature and ML-DSA-65 provides the post-quantum signature. New accounts require both signatures over a challenge that binds both public keys. Legacy accounts can authenticate once with Ed25519 and are upgraded when the client presents a valid ML-DSA key and signature. The application is not a formal cryptographic certification; keep the client, browser, server runtime, and deployment secrets trusted.
