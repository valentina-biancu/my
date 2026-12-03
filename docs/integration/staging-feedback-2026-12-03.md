# Staging feedback and dependency audit — 3 December 2026

## Observed deployment checkpoint (owner output)

- Access staging Worker version: `439f4e9d-f50e-4021-a999-7fc9290f77fb`; upload 120.91 KiB; SHELL_AUTH_CONFIG present; npm ci reported zero vulnerabilities in that Access installation.
- Shell staging Worker version: `7fc606f6-3b56-4001-ba3e-f7037887b765`; upload 66.62 KiB; named ACCESS binding present.
- Owner reached the connected interface and reported recurring dark flashes, low sign-in placement and a three-card Home limit.

These IDs establish the owner's deployment results, not a deployment of this follow-up change.

## Follow-up behaviour

Customer sign-in appears in the top navigation on public pages, including mobile. Home previews at most four pending/active purchases in its existing two-column grid (one column on narrow screens). My Products still shows all purchases; the drawer shows all active purchases and a total count including other purchase states. Bundle cards retain their integrated contents panel and full-width layout.

The original guard hid and reloaded the page every 30 seconds. The replacement requests the same protected HTTP route in the background, using no-store, same-origin cookies and no redirect following. Every response still traverses existing Access/session checks and before-release identity revalidation. A SHA-256 digest of the server-rendered view is returned only on successful protected HTML responses, in a response header and page meta tag. The digest is a display-change indicator, not an authorisation credential.

An unchanged successful check keeps the visible page in place. A changed authorised view hides and reloads. A denied/missing/failed response or eight-second timeout removes protected content and presents a safe retry screen. Background/pagehide events conceal; return/BFCache restoration rechecks before revealing. Old asynchronous responses cannot reveal hidden content. Visible pages check every 30 seconds; this is bounded detection, not instantaneous tab-wide revocation. No editable product UI is connected yet; future unsaved-work handling must replace automatic reload of changed editable views.

## Audit disposition — unresolved dependency work

The supplied `my-shell-staging-deploy` audit reports 25 findings (14 moderate, 11 high), including transitive parent-package findings. This is not a count of 25 independently exposed Worker vulnerabilities. It is also not a clean repository audit.

Current `my` CI runs `npm audit --audit-level=critical`, so high/moderate findings do not make that check fail. Do not equate green CI with zero vulnerabilities. The independent Access audit cannot establish the state of `my`.

Source inspection of the deployed Shell entrypoint and its local imports shows it uses local Shell modules, CSS and browser scripts with platform APIs; it does not import the listed Next/vinext, Zod, Drizzle or Node development-server dependencies. The Shell deployment command does not deploy the old Prevent app. This bounds the current Shell runtime assessment; it does not clear other apps, build tools or future connected products.

| Dependency group in the supplied report | Repository location / next work |
|---|---|
| Next, vinext, image-size, @vercel/og, satori | Old `apps/prevent` app/toolchain. Review supported upgrades and run its rendering/build tests before connecting/deploying it. Do not delete the app as an audit workaround. |
| Drizzle / esbuild-kit / nested esbuild | Prevent development tooling. Replace obsolete loader path with supported dependencies; verify migrations/build workflow without running live migrations. |
| Wrangler, Cloudflare Vite plugin, Miniflare, sharp, undici, ws | Prevent/local Worker tooling. Coordinate compatible upgrades; verify local Worker tests, plugin build and dry-runs. An npx-pinned deployment executable does not update the repository lockfile. |
| minimatch, typescript-eslint, syncpack | Lint/type/dependency tooling. Upgrade compatible parent versions and rerun repository validation. |
| terser | Transitive build dependency. Identify parent and verify patched resolution and output. |
| Zod | `packages/contracts` and `packages/content-pipeline` currently use v3. A proposed v4 upgrade is an API migration, not an automatic patch; preserve contract tests and validation behaviour. |

Do not run `npm audit fix --force`: the report proposes breaking upgrades/downgrades. In a separate reviewed dependency branch, reproduce a current JSON audit, map dependency paths with npm explain, verify official advisories and compatible fixes, update exact packages/lockfile, run clean-install/full validation, then record remaining findings. Stronger CI thresholds require closing findings or explicit tracked dispositions, not turning the audit off. Dependency remediation is still open; this UI follow-up does not claim to resolve it.

## Staging acceptance after deployment of this follow-up

1. Signed-out desktop and phone: Customer sign-in visible in top navigation before scrolling.
2. Four available purchases: four Home cards; five or more: four-card preview and accurate total, with all active purchases reachable in drawer/My Products.
3. Stay on a signed-in page for at least 90 seconds: no periodic dark flash or navigation reset while responses are unchanged.
4. Switch away and return: content only reappears after a successful check; Bundle selection remains when the view is unchanged.
5. Sign out in another tab, then return: protected content is removed or the authorised replacement page is loaded; no continuing access is granted by the digest.
6. Controlled network interruption: safe retry screen, no endless reload or stale protected content left visible after failed check.
7. Genuine session expiry can still require sign-in. Existing staging limits are short (five-minute idle / ten-minute absolute); this fix does not extend them.

Automated DOM/event tests do not prove native browser painting, accessibility or BFCache behaviour. Those require the owner/browser pass above.
