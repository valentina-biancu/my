# Action Plan pilot — verification checkpoint

8 December 2026. Local source build; synthetic data only. No merge or deployment implied.

## Source baseline

- My Navigator: `9d2ff15cab2dec07e18856db6d648e89882e8dd9`.
- Records: `c5f3a019d8f057c599dfe3c02608baf8f01989b0`.
- Action Plan design v0.5.1 and build spec v0.1 read from hf-code-docs at `e24008344251b9654e2c7b159ec277a883b0fee8`.
- Visual starting point: HeartFirst Tool Frame v0.1, retaining existing My Navigator shell styling and navigation.

## Observed results

| Check | Result | Scope |
| --- | --- | --- |
| Records targeted Action Plan tests | 13 passed | Domain, real command/read classes, synthetic authority/key/persistence providers |
| Records `npm run fixture:ci` | Passed; 768 unit/integration tests passed; teardown passed | Existing governed fixture checks plus the 13 pilot cases |
| Shell `node --test apps/shell/test/*.test.mjs` | 58 passed | Existing Shell checks plus four pilot view/isolation checks |
| Browser journey | 13 checks passed; no uncaught script errors | Real headless Chromium 143.0.7499.0, Playwright 1.57.0; desktop 1366×900 and mobile viewport 375×812 |
| Dependency boundaries | Passed | syncpack and dependency-cruiser |
| Secret scan | Passed | Existing scanner and its three tests |
| Binding verification | Passed | Existing Prevent and Shell configuration |
| Shell staging dry run | Passed; 75.19 KiB / gzip 21.30 KiB | Bundle only; no upload or deployment |

Browser checks cover description-only save; reload/reopen; incomplete review saving; selected output; actual JSON download; print-media isolation and print-event cleanup/repeat; two-tab conflicts; retry after committed save with lost response; editing during an in-flight save; stale preview suppression after changing selection; mobile drawer focus trap/inert/Escape/focus return; unsaved-print suppression; uncaught script errors. Desktop and mobile screenshots were inspected.

A local file-backed synthetic store survives restarting the service and stores encrypted envelopes. Its co-located test key is **not** evidence of hosted KMS custody. The test suite verifies durable synthetic reopening separately from browser reload. The synthetic authority provider is not Access and does not demonstrate a real magic-link journey.

## Explicitly not verified

- Live PostgreSQL/Neon, deployed Records Worker, write delegation, durable purchase membership or hosted KMS save/encrypt.
- Atomic revocation versus database commit across services, rotation and idempotency expiry cleanup.
- Native print-dialog cancellation, iOS/Safari/Firefox behaviour, or screen-reader announcements. Print events and CSS were exercised in Chromium; this is not equivalent to those manual checks.
- Governed output issuance/delivery, durable output snapshots, server-generated accessible PDFs or controlled sharing.
- Full monorepo build and remote CI conclusion are not inferred from the focused local runs.

The pilot is ready for **local review**, not live medical information or staging activation. See `action-plan-pilot.md` for exact start commands and the remaining connection work.

## Reproducing the browser run

`tests/action-plan/browser.mjs` starts its own loopback server and temporary synthetic store, then removes that store. Supply the Records pilot checkout, a Playwright module and a Chromium executable:

```text
RECORDS_ROOT=<absolute Records pilot checkout>
PLAYWRIGHT_MODULE=<absolute path to playwright/index.mjs>
CHROMIUM_EXECUTABLE=<absolute Chromium executable>
node tests/action-plan/browser.mjs
```

The verification environment obtained Chromium from `@sparticuz/chromium@143.0.4` and used Playwright 1.57.0 in a separate test-tools directory; neither was added to the application dependencies. Web security was not disabled. User review needs no Playwright installation.
