# Dependency audit — 7 December 2026

Scope: `my`, based on main `22f01795a9be6da3313ed866eb7fcd73ad4e2d04`.
No Access application, session policy, purchase permissions, UI layout or deployed resource changes.

## Resolution

The original lockfile reported 25 affected package entries (11 high, 14 moderate).
The candidate lockfile reports zero. Counts are npm dependency-report entries,
not distinct exploitable vulnerabilities in the deployed Shell.

- Upgrade Prevent's Next/ESLint configuration to 16.5.0, Vinext to 1.4.7,
  Cloudflare Vite plugin to 1.72.1, Wrangler to 4.171.0 and RSC plugin to 0.5.37.
- Upgrade shared Zod to 4.6.7 and Syncpack to 15.5.0. Preserve Syncpack's
  version-consistency checks and existing policy of not enforcing range style.
- Refresh affected transitive TypeScript ESLint, minimatch and Terser versions.
- Two bounded overrides are documented in `docs/overrides.md`. Do not run
  `npm audit fix --force`: its suggested Drizzle downgrade is not this fix.
- CI now rejects moderate-or-higher audit findings. Tool telemetry is disabled.

## Compatibility checks

The upgraded Prevent bundle imports `cloudflare:workers`. Its rendering test
therefore runs the actual bundle in Wrangler's local Workers runtime instead
of importing it into Node. It retains the HTTP status, content type and rendered
preview-metadata assertions. This is local runtime evidence, not a browser pass.

Dependency boundary checks exclude generated bundles and stop traversal inside
third-party code while retaining the dependency edges. Application and
shared-package source boundaries remain enforced.

Minified Vinext property chains produced false positives in the secret scanner.
JWT candidates now require a decodable JSON header with an algorithm field.
Synthetic tests verify credential rejection, no credential disclosure in errors,
property-chain acceptance and continued live-key pattern rejection. Build output
is still scanned; it was not excluded from secret checks.

The optional joined HTTP suite contained an obsolete free-account sign-in test.
It also failed on the unchanged baseline against current Access. Its replacement
verifies generic recovery responses, no email and no Shell session for an account
without purchases. No authentication implementation was changed.

## Evidence and limits

- Shell: 54 tests; content-schema migration: 3 tests; secret scanner: 3 tests.
- Joined Access–Shell suite: 22 tests using the isolated local Access checkout.
- Typecheck, lint, build, source boundaries, secret scan and binding checks.
- Local Prevent rendering and Shell/Prevent deployment dry-runs.
- Drizzle generated the example SQLite schema into a temporary directory;
  no database was contacted and no migration was applied.

Review CI on the PR for the independent clean-install verification. No staging
or production deployment is part of this change. A clean `npm ci` is required
after pulling the merged dependency changes. Deprecation warnings are distinct
from audit findings; some upstream packages remain deprecated.
