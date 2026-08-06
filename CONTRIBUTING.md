# Contributing

Thank you for helping improve ZeroTrust Authenticator.

## Development workflow

This project follows a trunk-based workflow. Keep `main` releasable and use short-lived branches for focused changes.

- Start from an up-to-date `main` branch.
- Create a short-lived branch for each change; do not maintain a long-lived `develop` branch.
- Open a pull request before merging into `main`.
- Keep pull requests small enough to review and include tests for behavioral changes.
- Do not push directly to `main` except for an agreed emergency fix.
- Squash-merge pull requests and delete the branch after merging.

## Commit messages

Use Conventional Commits without scopes. The type must be followed by a colon, for example:

```text
feat: add device enrollment
fix: reject stale vault revisions
docs: clarify recovery requirements
test: cover revoked sessions
chore: update dependencies
```

Do not use scoped forms such as `feat(auth): ...`. Keep the subject concise and written in the imperative mood.

## Local setup

Use Node.js 24+ and pnpm 11+. Run `pnpm install`, copy `.env.example` to `.env`, and use `pnpm dev` for the development server.

Before opening a pull request, run:

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build:node
pnpm audit --prod
```

For MongoDB integration coverage, use disposable MongoDB instances and run `pnpm test:integration` with `MONGODB_URI`, `MONGODB_CHECKPOINT_URI`, `DATA_ENCRYPTION_KEY`, and `MONGODB_INTEGRATION=1` set. Never point integration tests at production databases.

The CI workflow runs type checks, unit tests, MongoDB integration tests, and the production build for every pull request.

## Pull request requirements

Use the repository pull request template and use an unscoped Conventional Commit title such as `fix: reject stale vault revisions`.

Each pull request should explain:

- What changed and why.
- How the change was tested.
- Any configuration, migration, deployment, or compatibility impact.
- Any security or privacy impact.

Keep unrelated cleanup out of feature or security fixes. Update the README or relevant documentation when behavior, configuration, or deployment requirements change.

## Security-sensitive changes

Changes involving cryptography, recovery, vault serialization, authentication, device enrollment, or storage must include focused tests and explain the security impact in the pull request. Never include real authenticator secrets or recovery phrases in fixtures.

Do not commit `.env` files, credentials, OAuth secrets, recovery phrases, vault contents, database dumps, or production data. Report suspected vulnerabilities privately according to [SECURITY.md](SECURITY.md); do not open a public issue with exploit details or secrets.

## Dependencies and CI

- Keep `pnpm-lock.yaml` synchronized with dependency changes.
- Do not weaken security checks, authentication controls, or test coverage to make CI pass.
- Keep GitHub Actions pinned to reviewed commit SHAs.
- Review dependency changes for maintainer, permission, and install-script risk.

## Releases and deployment

Maintainers create release tags only from the CI-passing `main` branch. Existing release tags must not be moved or overwritten. Early releases should use pre-release versions such as `v0.1.0-alpha.2` and be clearly marked as pre-releases.

Production deployments must use the documented Caddy HTTPS configuration, strong secrets supplied through a secret store, separate MongoDB integrity storage, encrypted backups, and a tested restore procedure. Do not include deployment secrets in pull requests or release artifacts.
