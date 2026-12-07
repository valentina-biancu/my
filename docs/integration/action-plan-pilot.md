# Action Plan pilot — run and review

8 December 2026 · Local synthetic pilot; live Records remains disabled by agreement.

## What you can try

The existing My Navigator frame contains a Prevent Action Plan editor with Start, Do and Carry panels. Record an action with just its description, add optional information, save, reopen, revise, inspect history and choose a saved version's information for print or JSON download. Earlier versions remain intact. Unsaved edits are not silently replaced when a save completes or another tab saves.

The local pilot joins the new tool to the **existing Records encrypted command and read services**. It uses a clearly labelled, file-backed synthetic store and synthetic authority/key providers. Files survive restarting the local server. This is not a hosted PostgreSQL/KMS test, a real customer session or a replacement for the deployed sign-in flow. The co-located synthetic key is for tests only, not a medical-data security design.

No Access changes, Worker routes, bindings, migrations, production dependencies or live deployment are included. The existing Prevent app is not deleted. The pilot lives in Shell's product-view directory because My Navigator hosts the visible tool; Records remains a separate repository.

## Start it without changing your deployment folders

Use **two fresh sibling clones**, not the original Access/Records checkouts containing local notes and patches. From your GitHub directory, run:

```bat
git clone --branch feat/prevent-action-plan-pilot https://github.com/valentina-biancu/my.git my-action-plan-pilot
git clone --branch feat/prevent-action-plan-pilot https://github.com/valentina-biancu/records.git records-action-plan-pilot
cd my-action-plan-pilot
node apps/shell/pilot/server.mjs --synthetic --records-root "..\records-action-plan-pilot"
```

This local pilot uses Node's built-in modules; **you do not need npm ci to open it**. Use the project's Node version. The terminal should say:

```text
Synthetic Action Plan pilot: http://127.0.0.1:4317
No real health information. No AWS, email or staging calls.
```

Open **http://127.0.0.1:4317**, then **Open Action Plan**. Keep the terminal running. Use invented information only. Stop with Ctrl+C. Restarting the same command preserves your synthetic actions in `my-action-plan-pilot/.pilot-synthetic`. To reset them, stop the server and delete only that generated directory. Do not copy real data or keys into it.

If a branch has not yet been published or you do not have repository access, stop at the clone error; do not substitute another branch or your deployment checkout.

## A short review journey

1. Select **Record an action**. Enter an invented description and select **Save action**. Expect “Saved to the local synthetic Records store”.
2. Reload the page. Expect the same action and saved text. Stop/restart the server and reopen it to check persistence across processes.
3. Add a purpose. Set a date review with unfinished text. Save successfully; the unfinished input is retained without becoming a valid due date.
4. Open **Revision history**. Earlier versions are read-only and labelled historical.
5. Open the same action in a second tab. Save a change in the first, then a different change in the second. Expect a conflict with your edits preserved. Review the saved version and explicitly choose how to proceed; there is no silent overwrite.
6. In **Carry**, deselect Purpose, then preview. Expect no purpose text in the preview, downloaded JSON or print content. An unfinished review is represented by “Review arrangement not completed”, not the unfinished draft text.
7. Print, cancel, print again, and try Ctrl/Cmd+P. Without a prepared selection, printing gives guidance instead of the editor. Browser “Save as PDF” is supported; a server-generated PDF and durable output receipt are not claimed.
8. Check the mobile drawer, keyboard tabs, Escape and focus return. Read the page with your screen reader if available.

No sign-in/sign-out is simulated in this local harness. Real customer sign-in continues to be tested on the existing staging site.

## What is deliberately narrow

- Description, purpose, source, discussion/outcome, progress, review and effective-date choice are implemented. Responsibility, practical needs, independent questions, links, private annotations, copying and programme membership are deferred.
- **Save is explicit.** This pilot does not introduce an unagreed autosave timer. A pending retry retains the same command; newer typing remains unsaved until the next explicit save.
- Start, Do and Carry use the shared visual frame. Learn, Explore and Evidence await approved content; empty tabs are not displayed.
- The action list is a small pilot list, not the full tiered/archived Action Plan dashboard.
- Output field projection is Action Plan-specific. It is not a replacement for Records' governed output discovery/confirmation/delivery pipeline. Integrating that pipeline and Print-and-Share v0.4 remains subsequent work; no sharing feature is silently removed from the product plan.
- The local adapter's `/pilot/api/*` paths are test transport only, not proposed live APIs. It does not send a Shell session credential to Records.

## Verification and next connection

Automated results are recorded in `action-plan-pilot-evidence.md`. The next live connection must supply operation-bound write authority, durable purchase/record membership and head lookup, verified PostgreSQL operations and hosted KMS custody. Records freshness must follow the agreed access-control policy. None of these can be replaced by the synthetic provider's booleans or local files.

Once these connections are ready, mount the existing tool view at the purchase-bound destination using the current Shell session host. There is no reason to redesign sign-in or add a page for each protocol operation.
