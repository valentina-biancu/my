# Stage 1: connect existing Access to Shell

This change is independent of draft my PR #5. It requires the companion Access change adding the private `/internal/shell/purchases` operation. Access and Records remain separate repositories/services. No product app is replaced and no Records operation is enabled.

## What is connected

The existing Access welcome/recovery magic-link flow and browser-bound handoff now have an assembled Shell Worker. It uses the existing Shell authentication coordinator, private ShellAccess binding, CSRF-protected sign-out, purchase-scoped Access policy and Shell stylesheet. New server-rendered account pages receive the signed-in account's actual purchases. Existing synthetic navigation demos and tests remain intact and separate from the Worker bundle. The newer standalone sidebar prototype is not ported by this change; no new visual design is being approved here.

A purchase overview has a stable `/w/<purchase_id>` route. For this stage, that route's workspace reference is exactly the purchase ID. It creates no workspace database or new ownership authority. Bundle purchases stay single entries containing their source-linked product areas. Repeated purchases remain separate. A missing purchase never substitutes another. The overview is an account-scoped display, not permission to open product tools; the later product connection must recheck current paid authority.

`can_open` comes from Access's existing `current_purchase_access` view and active product status. Display dates are the purchase period; administrative/product restrictions can differ. The browser does not infer entitlement from those dates. Pending, refunded, blocked and ended purchases grant no paid tool through this slice. Retained Records rights are not inferred from purchase status.

No local fake session, sample purchases, fixture selector or mock permission fallback is bundled into the Worker. Only the original stylesheet is reused from `demo/`.

## Before any deployment

The files propose **staging only**:

- Shell Worker: `my-shell-staging`, origin `https://my-staging.shyntesy.com`.
- Access Worker: `shyntesy-access-staging`, origin `https://access-staging.shyntesy.com`, named entrypoint `ShellAccess`.
- Private binding: `ACCESS`; no public fetch fallback.
- Rate-limiter binding: `SHELL_AUTH_LIMIT`, namespace `1001`, 30 requests per minute per HMAC-derived IP key. Confirm this namespace is appropriate and unused for an unrelated limiter in the account before deployment. Cloudflare enforcement is an abuse control, not an authorisation control.

These hostnames come from the proposed Shell configuration and checked-in Access configuration, not an observation of deployed resources. Verify the actual staging origin (the project has also referenced `access-test.shyntesy.com`) and update both sides consistently before activation. Do not mix staging and production resources.

Review the proposed short staging policy below. The Worker requires independent cookie-encryption and logout-CSRF keys and rejects missing/malformed/equal keys. It has no production mode in this slice. The same encryption key must remain stable across requests/deployments for pending handoffs to complete; rotating it invalidates pending transactions. Established sessions remain governed by Access. Do not rotate or extend session authority implicitly.

## Deployment sequence — operator instructions, not executed

Use clean reviewed checkouts of both companion branches. Leave the owner's original modified repositories untouched. Review CI and the paired integration test before merging/deploying. If Access is Git-deployed, review its build/deployment settings; this change adds an opt-in private operation, and does not set `SHELL_AUTH_CONFIG` or switch existing links by itself.

1. Apply the existing Access migrations through `0013_shell_return_destination.sql` on **staging** if they are not already applied. Do not replay old patches or create a second database. Verify the existing staging `/ready` check.
2. Deploy the reviewed Access code containing `ShellAccess` and the purchase-list operation. Keep its current email destination configuration unchanged until Shell is ready. Ensure only the reviewed Shell Worker is assigned the named binding.
3. Generate two independent 32-byte random values locally and store each as a 64-character lowercase hex secret on the **Shell staging Worker**: `SHELL_COOKIE_KEY` and `SHELL_CSRF_KEY`. Never commit or share the values. Example generation command, run separately for each key:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   From the `my` root, Wrangler's interactive secret prompts are:

   ```sh
   npx wrangler@4.158.0 secret put SHELL_COOKIE_KEY --config apps/shell/wrangler.jsonc --env staging
   npx wrangler@4.158.0 secret put SHELL_CSRF_KEY --config apps/shell/wrangler.jsonc --env staging
   ```

   Creating a missing Worker or storing these secrets is an external change; perform this only as part of the agreed staging activation. If the Worker must be created first, deploy with Access's redirect still disabled: missing secrets return 503, not a bypass.

4. Build and then deploy Shell staging, after reviewing the hostname and binding:

   ```sh
   npx wrangler@4.158.0 deploy --dry-run --config apps/shell/wrangler.jsonc --env staging
   npx wrangler@4.158.0 deploy --config apps/shell/wrangler.jsonc --env staging
   ```

5. Set Access staging's `SHELL_AUTH_CONFIG` to the following proposed JSON, with verified origins. This is the explicit activation that redirects subsequent welcome/recovery sign-ins into Shell:

   ```json
   {"environment":"staging","shellOrigin":"https://my-staging.shyntesy.com","callback":"https://my-staging.shyntesy.com/auth/callback","transactionMs":600000,"codeMs":60000,"idleMs":300000,"absoluteMs":600000,"maxAuthAgeMs":3600000,"maxPending":3,"destinations":["home","products","workspace_overview","records","help"]}
   ```

   Match the Shell `SHELL_HOST_CONFIG` origin, environment, transaction period and destination list. Five-minute idle/ten-minute absolute Shell limits and a one-hour maximum root-authentication age are deliberately short staging values, not a decided production policy. Checks do not renew them. Keep this setting in the deployment source of truth so the next Git deployment does not silently remove it.

6. Run the browser acceptance checks below using synthetic staging accounts and Stripe test purchases. No real health information is needed. Record deployed commit SHAs, origins, named binding and outcomes without recording email links, cookies or secret values.

Rollback: remove Access staging's `SHELL_AUTH_CONFIG` to return subsequent email sign-ins to its existing flow. Existing Shell requests then fail closed; this does not undo purchases, remove records or claim to revoke sessions by itself. Use Access's established revocation process if revocation is required. Leave production untouched.

## Browser acceptance evidence still required

- Fresh purchase welcome email → Access confirmation → Shell Home → correct purchase overview. No credential remains in the final URL.
- Returning sign-in from `/w/<purchase_id>` → Access resubmit → fresh email → same purchase, including opening the email in a different browser. No silent account switch.
- Standalone, repeated and Bundle purchases display separately. Another account's purchase ID gives unavailable, not a replacement purchase.
- Existing account with no purchases signs in and receives a genuine empty list. A service failure instead shows purchases unavailable.
- Sign out → same-origin confirmation POST → Access revokes the connected root session → product overview requires sign-in again. GET logout alone must not revoke. Cross-origin POST must fail.
- Back/forward cache, hidden tabs and restored tabs revalidate. The read-only staging pages conceal on pagehide/background and reload on restoration; visible pages recheck through reload at most every 30 seconds. This is bounded revalidation, not instantaneous cross-tab broadcast. Verify browser-specific behaviour; do not claim no stale pixels without that browser evidence. Later editable screens need an unsaved-work strategy instead of this read-only reload policy.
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

Stage 2 connects minimal product apps under the selected purchase, rechecking paid authority. Stage 3 connects the existing Records implementation and hosted infrastructure. Stage 4 verifies the complete journey including saved content and return. Free registration, product editing, Records reads/saves/downloads and the polished sidebar prototype are not claimed complete by this Access–Shell slice.
