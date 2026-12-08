# Action Plan pilot — verification checkpoint

8 December 2026. Local source build; synthetic data only. No merge or deployment implied.

## Source baseline

- My Navigator: `9d2ff15cab2dec07e18856db6d648e89882e8dd9`.
- Records: `c5f3a019d8f057c599dfe3c02608baf8f01989b0`.
- Action Plan design v0.5.1 and build spec v0.1 read from hf-code-docs at `e24008344251b9654e2c7b159ec277a883b0fee8`.
- Visual reference: supplied HeartFirst Prevent Action Plan pilot v0.1 (SHA-256 `67b67df23ee5707cf553f0b704c1fbb76ab9e4747189d2e0ca5fa6adc7949452`), reviewed with hf-code-docs at `9c9eeade7347e2ac120aafb6300ff3350f23990d`. Existing Shell navigation retained.

## Observed results

| Check | Result | Scope |
| --- | --- | --- |
| Records targeted Action Plan tests | 25 passed (13 action + 12 output) | Domain, real command/read classes, synthetic authority/key/persistence providers |
| Records `npm run fixture:ci` | Passed; 780 unit/integration tests passed; teardown passed | Existing governed fixture checks plus 25 pilot cases |
| Shell `node --test apps/shell/test/*.test.mjs` | 58 passed | Existing Shell checks plus four pilot view/isolation checks |
| Browser journey | 13 checks passed; no uncaught script errors | Real headless Chromium 143.0.7499.0, Playwright 1.57.0; desktop 1366×900 and mobile viewport 375×812 |
| Dependency boundaries | Passed | syncpack and dependency-cruiser |
| Secret scan | Passed | Existing scanner and its three tests |
| Binding verification | Passed | Existing Prevent and Shell configuration |
| Shell staging dry run (original pilot checkpoint) | Previously passed; not repeated for this local-only update | No Worker entrypoint/configuration change; no upload or deployment |

Browser checks cover description-only save; reload/reopen; incomplete review saving; selected output; confirmed HTML download; print-media isolation and print-event cleanup/repeat; two-tab conflicts; retry after committed save with lost response; editing during an in-flight save; stale preview suppression after changing selection; mobile drawer focus trap/inert/Escape/focus return; unsaved-print suppression; uncaught script errors. Desktop and mobile screenshots were inspected.

A local file-backed synthetic store survives restarting the service and stores encrypted envelopes. Its co-located test key is **not** evidence of hosted KMS custody. The test suite verifies durable synthetic reopening separately from browser reload. The synthetic authority provider is not Access and does not demonstrate a real magic-link journey.

## Explicitly not verified

- Live PostgreSQL/Neon, deployed Records Worker, write delegation, durable purchase membership or hosted KMS save/encrypt.
- Atomic revocation versus database commit across services, rotation and idempotency expiry cleanup.
- Native print-dialog cancellation, iOS/Safari/Firefox behaviour, or screen-reader announcements. Print events and CSS were exercised in Chromium; this is not equivalent to those manual checks.
- Hosted/durable output issuance and delivery, server-generated accessible PDFs or controlled sharing. The existing governed output flow is exercised with its in-memory repository and synthetic authority.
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

## Updated output checks

The twelve output tests cover multiple actions, semantic deselection, exact source versions, changed-head rejection, immutable confirmed output, idempotent confirmation, independently denied output permission, revoked/recent-authentication checks, cross-workspace handles, delivery expiry/retrieval limits, expired preview, forged context, escaped HTML, explicit discussion status, and authority/source changes during rendering. The action suite continues to verify separately authorised retained reads after paid write access ends. Retained output issuance is not claimed.

The 13 browser checks use the same test runner and now exercise actual framework confirmation/delivery and HTML download. Native print-dialog and screen-reader verification remain manual tasks. Output state is memory-only; action records remain file-backed encrypted synthetic fixtures.

## Input readability correction — 8 December 2026

The pilot had used an undefined `--card` variable with a white fallback while inheriting pale dark-theme text. It now uses the Shell's `--panel`/`--text` pair, with matching caret and explicit placeholder/option colours. The browser suite now has **14 passing checks**, including computed input text contrast of at least 4.5:1 and caret checks in both dark and light themes. All 58 Shell tests also pass. This correction changes labels/help text and styling, not the Records payload or permissions. The practical field gaps raised in customer review are recorded in the run guide.

## SMARTER update — 8 December 2026

Records `fixture:ci`: **782 tests passed**, including 27 Action Plan/output cases. Shell: **58 tests passed**. Real Chromium: **15 browser checks passed**. The added journey saves/reopens SMARTER fields and reported health-team agreement, includes a backup plan in output while excluding support/question/motivation, and exercises the existing conflict/retry protections with the larger payload. A revision-count assertion now measures the count before retry and requires exactly one added version, rather than assuming a fixed number of earlier saves. Dark/light contrast verification remains part of the browser run.

This extends the local pilot only. Timing remains literal optional text; there is no reminder system or clinical success claim. Native print-dialog and screen-reader testing remain outstanding.
