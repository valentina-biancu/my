# Small system integration app

This is an engineering screen for connecting My Navigator, product authority and Records. It is **not Prevent's four tools or programme**, a new login system, or a deployable service. Only synthetic data may be used at this stage.

The older `apps/prevent` source remains untouched by this change because it was still present on GitHub main when inspected. The owner's separate removal/archive must be reconciled before changing deployment paths.

## See it locally

From the `my` root:

```sh
npm run demo --workspace @my/integration
```

Open http://127.0.0.1:4310. Stop with Ctrl+C. This preview needs no external services or additional package dependencies. It listens only on the local loopback address. It deliberately offers active, ended, denied and unavailable examples; all are synthetic, with no email, login, database, network call or saving. The sign-out link explains that no real session exists.

Run the component checks:

```sh
npm test --workspace @my/integration
```

Run the five joined Shell HTTP/product checks from the same root:

```sh
npm test --workspace @my/tests
```

Expected: 12 component tests and 5 joined tests pass, with zero failures. The joined tests use the actual Shell HTTP coordinator with synthetic authority providers: they cover preserved sign-in destination, account denial, exact workspace selection and revocation during a read. They run in the normal root `npm test` workspace pipeline too.

Success means these local checks passed. It does not mean hosted Access/Records connections passed.

## Actual host integration

`src/product.mjs` exports `createIntegrationProduct`, `integrationRoute` and `integrationDestination`. The existing Shell HTTP host can use this screen as its protected `renderAccount` branch and register the `integration` page key. The host must authenticate the account before calling it and recheck the account before releasing the response, as the Shell host already requires. Do not expose this renderer as an unauthenticated route. Compose through a shared package or host entrypoint as appropriate; do not introduce app-to-app source imports.

The required server adapters are internal composition seams, **not invented Access/Records endpoints or changes to their wire contracts**:

- `authorize({identity, workspaceId})`: check live account/workspace/purchase authority; return null for unknown/denied destinations. Otherwise return `{workspaceId, purchaseId, product:'prevent', access:'active'|'ended', canRead:boolean, recordTarget:null|{case_id,record_id,version_id}}`. Resolve the record target on the server under approved authority. Paid access and retained read permission are independent. Errors mean unavailable, not no purchases.
- `readRecord({identity, workspaceId, purchaseId, product, target})`: use the agreed operation-bound delegation and current Records permission checks to read precisely that synthetic version; return `{text}` as a bounded display projection. Never send the Shell credential to Records. The domain payload and credential transport remain the owning services' contracts; `{text}` is not a new Records schema.

The screen calls authority again after the asynchronous read and suppresses content on changed permission/context. Adapters remain responsible for live request/account binding and Records authority; this component is not a replacement for them. Unknown query parameters and browser-selected record IDs are not accepted. The response is no-store with a restrictive CSP and escaped output. No browser storage is used.

## Explicitly outstanding

1. Assemble the actual Shell Worker host, live purchase/workspace mapping, private binding and explicit host policy. The fixture preview is never a fallback for missing adapters.
2. Assemble private Records staging and hosted workload/database/key access; prove allowed and wrong-account reads end to end. The exact-version delegated reader does not itself provide record discovery or automatic person provisioning.
3. Implement an agreed authorised write operation, expected revision, retry/idempotency and recovery. **Save is disabled because this is not connected yet.** No new write permission or generic health schema is introduced here.
4. Wire real sign-out through the Shell host, then verify expiry, account revocation, restored tabs, failures and native browser behaviour in staging.

No Wrangler configuration, migrations, secrets, AWS resources, production routes or existing app deployment settings are changed. This app can be replaced with real product screens once the service connections work; its synthetic display text must not become the product data model.
