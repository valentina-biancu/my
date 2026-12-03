# My Navigator v4.6 connected to Access

This update ports the supplied v4.6 visual design onto the existing authenticated Shell. It does not deploy the standalone HTML or create another authentication system. Access and Records remain separate services/repositories.

## Reused interface

Source: `My-Navigator-v4_6-2026-11-30.html`, SHA-256 `d2821a936ea07829a569f00b5e2d5147e613883dfb7d1aa2020102f4554d931a`.

The original colour tokens, gradients, card layout, sidebar dimensions, responsive rules, icon symbols and typography declarations are extracted into `apps/shell/ui`. Presentation-only JavaScript controls the drawer, theme, sidebar collapse and Bundle area selection. It stores only theme/collapse preferences; no account or record data. Fonts use the source's local fallback stack when DM Sans/Source Serif 4 are unavailable; external Google Fonts requests are not enabled on authenticated pages. Self-hosting the original fonts remains a visual parity task.

Connected pages retain the Home hero, Recognise cards, purchase cards, Bundle contents cards, My Products matrix, per-purchase pages, internal Bundle area selector, breadcrumbs and bottom return controls. Tools are presented in their product cards with an honest not-yet-connected state, rather than clickable empty tool pages. Prevent lists four distinct tools plus its separate 30-Day Programme.

## Data and authority

`server/account-pages.mjs` continues to strictly validate the private purchase projection. Rendering happens on the server after authentication; the account is rechecked before releasing the response. No browser call to private Access APIs, fixture fallback, invented Records permission or account-ID override is introduced.

Purchase ID is the current workspace route reference. Bundle maps from `navigator_bundle`; per-product `can_open` is retained across the matrix and Bundle views. Dates are formatted by one helper for cards/sidebar/pages. Null dates remain unavailable. A refunded/disputed/unavailable purchase is not described as expired merely because it cannot open. Date ordering is display-only, not authority or import chronology.

Only purchases with some current product availability appear in Open now. Previous/unavailable purchases remain on My Products. Foreign purchase routes return a non-disclosing 404 and do not substitute another purchase.

## Customer access, not free accounts

Public Home contains no simulated account, Records entry, saving or signup. Recognise/public resources remain outside the account system. Customer sign-in points to `/auth/sign-in`, which validates the allowed destination and redirects to the existing Access `/recover`. No Shell transaction is needed merely to request a link.

After the existing email confirmation, Access redirects to `/auth/start` and the existing browser-bound single-use handoff runs unchanged. Explicit local session recovery remains available when an old Shell cookie cannot be verified; it does not claim to revoke other sessions. Customer sign-in/recovery, logout and error pages use the same presentation shell. Authentication form responses retain strict-origin referrer policy so native same-origin POSTs preserve their Origin check.

The companion Access update limits recovery-email issuance to existing active accounts with a paid or previously paid purchase state (paid, partially_refunded, refunded, disputed). It does not require active tool access and does not create accounts. Unknown/non-customer requests keep the existing enumeration-safe response. Previously issued sessions are still subject to their existing session and operation checks; this change is not a bulk revocation.

## Deliberately not claimed

- Records reads, writes, copying, personal downloads and selective printing are not connected. No synthetic personal data is displayed.
- Product content/apps are not rebuilt here. Public resource cards retain the prototype summaries and link to the public HeartFirst site; they are not a completed content library.
- There is no durable last-page/content resumption. Bundle hash selection is presentation within the current purchase, not a new authorised server destination.
- The current allowlisted handoff preserves purchase-level destinations. A Bundle area hash is not yet carried through a sign-in round trip; adding finer destinations needs contract tests.
- The shared information/print page is not the final selected-output sharing implementation.
- The real-device drawer/screen-reader/print pass remains outstanding. Local Chromium could not launch because its binary is absent; Node tests are not browser tests.

## Verification

Run from the `my` root:

```sh
npm test --workspace @my/shell
```

Cross-repository assembled Worker tests require an isolated Access checkout (absolute path; these services do not become runtime dependencies):

```sh
HF_ACCESS_REPO=/absolute/path/to/access node --test apps/shell/test-support/connected-shell.integration.mjs
```

Windows PowerShell equivalent:

```powershell
$env:HF_ACCESS_REPO = 'C:\absolute\path\to\access'
node --test apps/shell/test-support/connected-shell.integration.mjs
```

Staging bundle check:

```sh
npx wrangler@4.158.0 deploy --dry-run --env staging --config apps/shell/wrangler.jsonc
```

Runtime credentials, keys, bindings and production configuration are not changed by the UI port. The Access staging configuration in the companion PR records the exact activation already supplied and deployed by the owner on 2 December. Do not copy it into production.
