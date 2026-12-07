import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { actionPlanBody } from "../products/action-plan/view.mjs";
import { navigatorPage } from "../ui/navigator.mjs";
const p = {
  purchase_id: "test",
  name: "<script>unsafe</script>",
  access_from: "2026-12-01T10:00:00.000Z",
  access_until: "2027-03-01T10:00:00.000Z",
};
test("pilot view escapes purchase labels and exposes one editor with explicit save", () => {
  const html = actionPlanBody(p);
  assert.doesNotMatch(html, /<script>unsafe/);
  assert.match(html, /&lt;script&gt;/);
  assert.equal((html.match(/id="ap-form"/g) ?? []).length, 1);
  assert.match(html, /role="status"/);
  assert.match(html, /aria-controls="panel-carry"/);
  assert.doesNotMatch(html, /auto.?save/i);
});
test("live shell retains its session guard and sign-out controls by default", async () => {
  const html = await navigatorPage({
    body: "test",
    authenticated: true,
  }).text();
  assert.match(html, /session-guard.mjs/);
  assert.match(html, /href="\/auth\/logout"/);
  assert.doesNotMatch(html, /Synthetic pilot|pilot\/action-plan/);
});
test("explicit preview uses the same shell without pretending to authenticate", async () => {
  const html = await navigatorPage({
    body: actionPlanBody(p),
    authenticated: true,
    preview: true,
    extraScripts: ["/pilot/action-plan.mjs"],
    extraStyles: ["/pilot/style.css"],
  }).text();
  assert.match(html, /Synthetic pilot/);
  assert.doesNotMatch(html, /session-guard.mjs|href="\/auth\/logout"/);
  assert.match(html, /type="module" src="\/pilot\/action-plan.mjs"/);
});
test("deployed worker has no synthetic runtime or pilot route activation", async () => {
  const worker = await readFile(
    new URL("../worker/index.mjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(worker, /pilot|action-plan|synthetic-runtime/);
});
