# Stage 1: connect existing Access to Shell

This Access–Shell connection requires the companion Access change adding the private `/internal/shell/purchases` operation. Access and Records remain separate repositories/services. No product app is replaced and no Records operation is enabled.

## What is connected

The existing Access welcome/recovery magic-link flow and browser-bound handoff now have an assembled Shell Worker. It uses the existing Shell authentication coordinator, private ShellAccess binding, CSRF-protected sign-out, purchase-scoped Access policy and Shell stylesheet. New server-rendered account pages receive the signed-in account's actual purchases. Existing synthetic navigation demos and tests remain intact and separate from the Worker bundle. The v4.6 sidebar, cards, Bundle presentation and responsive layout are now ported onto the connected Worker. See [the v4.6 connection notes](navigator-v46-connected.md) for the exact source, mapping and remaining limitations.

A purchase overview has a stable `/w/<purchase_id>` route. For this stage, that route's workspace reference is exactly the purchase ID. It creates no workspace database or new ownership authority. Bundle purchases stay single entries containing their source-linked product areas. Repeated purchases remain separate. A missing purchase never substitutes another. The overview is an account-scoped display, not permission to open product tools; the later product connection must recheck current paid authority.

`can_open` comes from Access's existing `current_purchase_access` view and active product status. Display dates are the purchase period; administrative/product restrictions can differ. The browser does not infer entitlement from those dates. Pending, refunded, blocked and ended purchases grant no paid tool through this slice. Retained Records rights are not inferred from purchase status.

No local fake session, sample purchases, fixture selector or mock permission fallback is bundled into the Worker. The connected interface lives in `apps/shell/ui`; the older synthetic demo remains separate.

## Updating the existing staging deployment — 3 December 2026

The owner has already deployed both staging Workers, applied migrations through 0013, uploaded both Shell secrets and activated the matching Access configuration. This update needs code deployments, not another setup. Access PR #30 records the existing staging `SHELL_AUTH_CONFIG` in source. My PR #6 supplies the connected v4.6 interface.

After both PRs merge, use fresh worktrees so the original repositories and earlier deployment worktrees retain their unpushed notes, patches and configuration edits. From a Windows terminal, run each command separately and stop if a command fails. These folder names must not already exist:

```bat
git -C "C:/Users/dan/Documents/GitHub/access" fetch origin
git -C "C:/Users/dan/Documents/GitHub/access" worktree add --detach "C:/Users/dan/Documents/GitHub/access-connected-v46-deploy" origin/main
cd "C:/Users/dan/Documents/GitHub/access-connected-v46-deploy"
npm ci
npx wrangler@4.158.0 deploy --dry-run --env staging --config wrangler.jsonc
npx wrangler@4.158.0 deploy --env staging --config wrangler.jsonc
```

Then update My Navigator:

```bat
git -C "C:/Users/dan/Documents/GitHub/my" fetch origin
git -C "C:/Users/dan/Documents/GitHub/my" worktree add --detach "C:/Users/dan/Documents/GitHub/my-connected-v46-deploy" origin/main
cd "C:/Users/dan/Documents/GitHub/my-connected-v46-deploy"
npm ci
npx wrangler@4.158.0 deploy --dry-run --env staging --config apps/shell/wrangler.jsonc
npx wrangler@4.158.0 deploy --env staging --config apps/shell/wrangler.jsonc
```

Confirm the checked-out commits include the merged PRs before deployment (`git log -3 --oneline`); record the deployed Worker version IDs. Fetch/worktree creation does not push, apply or commit the original local files. Do not rotate `SHELL_COOKIE_KEY` or `SHELL_CSRF_KEY`, rerun migrations, change production, or copy Access's `SHELL_AUTH_CONFIG` into the Shell's separate `SHELL_HOST_CONFIG`.

## Existing staging topology

The checked-in configuration is **staging only**:

- Shell Worker: `my-shell-staging`, origin `https://my-staging.shyntesy.com`.
- Access Worker: `shyntesy-access-staging`, origin `https://access-staging.shyntesy.com`, named entrypoint `ShellAccess`.
- Private binding: `ACCESS`; no public fetch fallback.
- Rate-limiter binding: `SHELL_AUTH_LIMIT`, namespace `1001`, 30 requests per minute per HMAC-derived IP key. Confirm this namespace is appropriate and unused for an unrelated limiter in the account before deployment. Cloudflare enforcement is an abuse control, not an authorisation control.

The owner confirmed on 1 December 2026 that Access staging is `https://access-staging.shyntesy.com`, served by `shyntesy-access-staging`. The owner subsequently deployed the Shell custom domain and verified fresh-link entry on 2 December. Do not mix staging and production resources.

Review the proposed short staging policy below. The Worker requires independent cookie-encryption and logout-CSRF keys and rejects missing/malformed/equal keys. It has no production mode in this slice. The same encryption key must remain stable across requests/deployments for pending handoffs to complete; rotating it invalidates pending transactions. Established sessions remain governed by Access. Do not rotate or extend session authority implicitly.

## Configuration and rollback

The existing Access staging configuration and Shell host configuration must keep their origins and destination lists aligned. Five-minute idle/ten-minute absolute Shell limits and a one-hour maximum root-authentication age are deliberately short staging values, not a decided production policy. Checks do not renew them. Keep configuration in source so later deployments do not remove activation. Runtime secrets remain in Cloudflare.

Rollback: remove Access staging's `SHELL_AUTH_CONFIG` to return subsequent email sign-ins to its existing flow. Existing Shell requests then fail closed; this does not undo purchases, remove records or claim to revoke sessions by itself. Use Access's established revocation process if revocation is required. Leave production untouched.

## Browser acceptance evidence still required

- Fresh purchase welcome email → Access confirmation → Shell Home → correct purchase overview. No credential remains in the final URL.
- Returning sign-in from `/w/<purchase_id>` → Access resubmit → fresh email → same purchase, including opening the email in a different browser. No silent account switch.
- Standalone, repeated and Bundle purchases display separately. Another account's purchase ID gives unavailable, not a replacement purchase.
- Recovery requests for unknown addresses or accounts with no purchases retain the generic public response, send no email and create no account. Previous customers can request a link even when paid access has ended. Already issued sessions still undergo existing authority checks. A purchase-service failure shows unavailable, never a fabricated empty account.
- Sign out → same-origin confirmation POST → Access revokes the connected root session → product overview requires sign-in again. GET logout alone must not revoke. Cross-origin POST must fail.
- Back/forward cache, hidden tabs and restored tabs revalidate. The read-only staging pages conceal on pagehide/background and revalidate on restoration. Visible pages request the same protected route in the background every 30 seconds. An unchanged authorised response leaves the page visible; a changed view conceals then reloads; denied, failed or timed-out checks remove the protected content and offer a retry. Checks use an eight-second timeout. The response digest detects display changes and is not an authority credential. This is bounded revalidation, not instantaneous cross-tab broadcast. Verify browser-specific behaviour; do not claim no stale pixels without that browser evidence. Later editable screens need an unsaved-work strategy instead of this read-only reload policy.
- Expired/reused/wrong-browser handoffs, missing keys/binding and provider outages fail without granting access. No email, cookie, handoff value or purchase payload in logs.
- Rate limiting, secure host-only HttpOnly cookies and CSP work in the actual deployment.

## Developer checks

Ordinary Shell checks remain `npm test --workspace @my/shell`. Access checks remain `npm test` in Access.

The cross-repository suite uses the actual assembled Shell Worker (bundled with the installed Access esbuild), Access Worker/D1 and the named binding. The fixture supplies test accounts, captured email and an injected rate limiter. No live service or external email is used:

```sh
HF_ACCESS_REPO=/absolute/path/to/companion-access node --test apps/shell/test-support/connected-shell.integration.mjs
```

PowerShell equivalent:

```powershell
$env:HF_ACCESS_REPO = "C:/path/to/companion-access"
node --test apps/shell/test-support/connected-shell.integration.mjs
```

Access dependencies must already be installed in that isolated checkout. The owner does not need to rerun this developer suite to review the paired PRs.

## Explicitly next

Stage 2 connects minimal product apps under the selected purchase, rechecking paid authority. Stage 3 connects the existing Records implementation and hosted infrastructure. Stage 4 verifies the complete journey including saved content and return. There are no free accounts or public registration. Product editing and Records reads/saves/downloads are not yet connected. The v4.6 presentation is integrated; real-browser/mobile/screen-reader verification and self-hosted font parity remain outstanding.
