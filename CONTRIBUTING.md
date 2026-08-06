# Contributing

Thank you for helping improve ZeroTrust Authenticator.

## Local setup

Use Node.js 24+ and pnpm 11+. Run `pnpm install`, copy `.env.example` to `.env`, and use `pnpm dev` for the development server.

Before opening a pull request, run:

```sh
pnpm check
pnpm test
pnpm build
```

For MongoDB integration coverage, start disposable MongoDB instances and run `pnpm test:integration` with `MONGODB_URI`, `MONGODB_CHECKPOINT_URI`, `DATA_ENCRYPTION_KEY`, and `MONGODB_INTEGRATION=1` set.

## Security-sensitive changes

Changes involving cryptography, recovery, vault serialization, authentication, device enrollment, or storage must include focused tests and explain the security impact in the pull request. Never include real authenticator secrets or recovery phrases in fixtures.
