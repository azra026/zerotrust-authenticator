## Summary

<!-- Describe what changed and why. Link related issues or discussions. -->

## Change type

- [ ] `feat:` New functionality
- [ ] `fix:` Bug or security fix
- [ ] `docs:` Documentation only
- [ ] `test:` Test-only change
- [ ] `refactor:` Internal restructuring
- [ ] `chore:` Maintenance or dependency update
- [ ] `ci:` Build or workflow change

## Validation

- [ ] `pnpm check`
- [ ] `pnpm test`
- [ ] `pnpm build:node`
- [ ] `pnpm audit --prod`
- [ ] `pnpm test:integration` (when storage, authentication, session, or vault persistence is affected)
- [ ] I added or updated focused tests for behavioral changes.

## Security and privacy

- [ ] This change does not include secrets, credentials, recovery phrases, vault contents, production data, or database dumps.
- [ ] I considered attacker-controlled input, authorization, authentication, session, and tenant-isolation impact where applicable.
- [ ] I documented the security impact, including why it is safe, or described the required security review.
- [ ] I did not run destructive tests against production systems.

## Configuration and deployment

- [ ] No configuration, migration, backup, or deployment action is required.
- [ ] If configuration or deployment behavior changed, I updated the relevant documentation and described the rollout or rollback plan below.

## Documentation and compatibility

- [ ] User-facing or operational documentation is updated where needed.
- [ ] I identified breaking changes, compatibility risks, or regression areas below.

## Notes for reviewers

<!-- Mention tradeoffs, known limitations, migration steps, or areas needing extra review. -->
