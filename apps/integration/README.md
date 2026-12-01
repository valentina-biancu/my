# Small system integration app

This is an engineering screen for connecting My Navigator, product authority and Records. It is **not Prevent's four tools or programme**, a new login system, or a deployable service. Only synthetic data may be used at this stage.

The older `apps/prevent` source remains untouched by this change because it was still present on GitHub main when inspected. The owner's separate removal/archive must be reconciled before changing deployment paths.

## Review the existing Shell experience

The default preview now opens the existing Shell demo, preserving its sign-in demonstration, purchase chooser, standalone/Bundle/ended/unavailable scenarios, Records information page, return paths, session-expiry example and sign-out control. It does not replace Shell with the isolated four-link screen.

To review this branch without touching an existing checkout, run these commands from your original `my` repository (only once):

```sh
git fetch origin
git worktree add -b review-integration-app ../my-integration-review origin/feat/small-integration-app
cd ../my-integration-review
```

If you already created that review worktree, update it there instead:

```sh
git status --short
git pull --ff-only origin feat/small-integration-app
```

The status output should be empty before updating. If it contains changes, preserve those changes and resolve the update separately; do not reset or discard them.

From the review worktree root:

```sh
npm run demo --workspace @my/integration
```

Open http://127.0.0.1:4173. Stop with Ctrl+C. This is the existing synthetic Shell preview: its Sign out control clears the preview's simulated session, not a live Access session. It sends no email and saves no records. No extra dependencies are required for this preview.

The original isolated component preview is still available explicitly as `npm run demo:isolated --workspace @my/integration` on port 4310. It has no authenticated session and cannot demonstrate logout. It is not the recommended customer-journey review.

## Verification and what it establishes

```sh
npm test --workspace @my/integration
npm test --workspace @my/tests
```

Expected: 12 component tests and 5 joined Shell/product tests pass, with zero failures. These are synthetic authority checks and also run in the normal root `npm test` workspace pipeline.

`tests/reuse/access-shell-product.integration.mjs` additionally reuses the existing cross-repository Access HTTP journey harness. It runs the actual Access Worker code, local D1 and named ShellAccess binding with the existing Shell HTTP host and the small product renderer. Its four tests cover:

- Authenticated Shell entry, opening the product, real local Access root-session revocation via logout, and denied re-entry without sign-in.
- Access recovery email capture, opening the link in another browser, and preserving the Bundle destination into the product screen.
- An existing account with no purchases signing in, but being denied the test Bundle.
- Malformed callbacks and external return destinations being rejected.

These are local integration tests, not live email or staging evidence. Workspace ownership and the Records projection are explicitly test fixtures. They do not prove a hosted Records read. A developer can run this suite with an isolated Access checkout and its existing installed development dependencies:

```sh
HF_ACCESS_REPO=/absolute/path/to/access node --test tests/reuse/access-shell-product.integration.mjs
```

The environment-variable syntax above is for a POSIX shell. In PowerShell, use `$env:HF_ACCESS_REPO = "C:/path/to/access"`, then run the `node --test` command separately. The owner does not need to repeat this developer suite to review the PR.

## Existing work retained

No Shell scenario, navigation test, Access authentication implementation or Records implementation is removed. The newer standalone My Navigator sidebar prototype is not yet the checked-in Shell demo; this PR does not claim to have ported it. Keep that prototype as the visual reference rather than treating this older demo as a new design decision.

The product renderer is already exercised inside the real Shell host in the local cross-repository suite. The standalone preview is not a production entrypoint. Authentication belongs to Access; the renderer never substitutes its synthetic fixtures for missing service adapters.

## Actual host integration

`src/product.mjs` exports `createIntegrationProduct`, `integrationRoute` and `integrationDestination`. The existing Shell HTTP host can use this screen as its protected `renderAccount` branch and register the `integration` page key. The host must authenticate the account before calling it and recheck the account before releasing the response, as the Shell host already requires. Do not expose this renderer as an unauthenticated route. Compose through a shared package or host entrypoint as appropriate; do not introduce app-to-app source imports.

The required server adapters are internal composition seams, **not invented Access/Records endpoints or changes to their wire contracts**:

- `authorize({identity, workspaceId})`: check live account/workspace/purchase authority; return null for unknown/denied destinations. Otherwise return `{workspaceId, purchaseId, product:'prevent', access:'active'|'ended', canRead:boolean, recordTarget:null|{case_id,record_id,version_id}}`. Resolve the record target on the server under approved authority. Paid access and retained read permission are independent. Errors mean unavailable, not no purchases.
- `readRecord({identity, workspaceId, purchaseId, product, target})`: use the agreed operation-bound delegation and current Records permission checks to read precisely that synthetic version; return `{text}` as a bounded display projection. Never send the Shell credential to Records. The domain payload and credential transport remain the owning services' contracts; `{text}` is not a new Records schema.

The screen calls authority again after the asynchronous read and suppresses content on changed permission/context. Adapters remain responsible for live request/account binding and Records authority; this component is not a replacement for them. Unknown query parameters and browser-selected record IDs are not accepted. The response is no-store with a restrictive CSP and escaped output. No browser storage is used.

## Explicitly outstanding

1. Assemble the deployed Shell Worker host, live purchase/workspace mapping, private binding and explicit host policy. The inspected Access ShellAccess entrypoint currently exposes begin/redeem/check/revoke, not purchase listing or Records delegation; those host connections are an explicit remaining gap, not functionality supplied by this renderer. The fixture preview is never a fallback for missing adapters.
2. Assemble private Records staging and hosted workload/database/key access; prove allowed and wrong-account reads end to end. The exact-version delegated reader does not itself provide record discovery or automatic person provisioning.
3. Implement an agreed authorised write operation, expected revision, retry/idempotency and recovery. **Save is disabled because this is not connected yet.** No new write permission or generic health schema is introduced here.
4. Wire real sign-out through the Shell host, then verify expiry, account revocation, restored tabs, failures and native browser behaviour in staging.

No Wrangler configuration, migrations, secrets, AWS resources, production routes or existing app deployment settings are changed. This app can be replaced with real product screens once the service connections work; its synthetic display text must not become the product data model.
