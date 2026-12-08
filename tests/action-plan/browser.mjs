// Run with PLAYWRIGHT_MODULE=<absolute module path>, CHROMIUM_EXECUTABLE=<path>,
// RECORDS_ROOT=<Records pilot checkout>. Test dependencies are not production dependencies.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
if (
  !process.env.PLAYWRIGHT_MODULE ||
  !process.env.CHROMIUM_EXECUTABLE ||
  !process.env.RECORDS_ROOT
)
  throw Error(
    "Provide PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE and RECORDS_ROOT",
  );
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const directory = await mkdtemp(join(tmpdir(), "hf-action-browser-")),
  port = 4327,
  origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [
  join(root, "apps/shell/pilot/server.mjs"),
  "--synthetic",
  "--records-root",
  process.env.RECORDS_ROOT,
  "--data-dir",
  directory,
  "--port",
  String(port),
]);
await new Promise((ok, no) => {
  const t = setTimeout(() => no(Error("server timeout")), 10000);
  server.stdout.once("data", () => {
    clearTimeout(t);
    ok();
  });
  server.once("error", no);
  server.once("exit", () => no(Error("server exited")));
});
let browser,
  count = 0;
const errors = [];
const check = (name) => {
  count++;
  console.log("PASS " + name);
};
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-zygote",
      "--single-process",
      "--use-gl=angle",
      "--use-angle=swiftshader",
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    acceptDownloads: true,
  });
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const page = await context.newPage();
  const url = origin + "/w/synthetic-prevent/action-plan";
  await page.goto(url);
  await page.waitForFunction(() =>
    document
      .getElementById("ap-list")
      .textContent.includes("No saved actions yet."),
  );
  await page.locator("#tab-start").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page.locator("#tab-do").getAttribute("aria-selected"),
    "true",
  );
  await page.locator("#ap-new").click();
  // Check real computed foreground/background pairs, including the theme switch.
  for (const theme of ["dark", "light"]) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    const colours = await page
      .locator(".ap-field textarea, .ap-field input, .ap-field select")
      .evaluateAll((nodes) =>
        nodes.map((n) => {
          const s = getComputedStyle(n);
          return {
            id: n.id,
            text: s.color,
            background: s.backgroundColor,
            caret: s.caretColor,
          };
        }),
      );
    const luminance = (colour) => {
      const rgb = colour
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number)
        .map((v) => {
          v /= 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    for (const c of colours) {
      const a = luminance(c.text),
        b = luminance(c.background);
      assert.ok(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
        `${theme}: unreadable ${c.id}`,
      );
      assert.equal(c.caret, c.text, `${theme}: invisible caret ${c.id}`);
    }
    await page.locator("#ap-description").fill("Visible typed text");
    assert.equal(
      await page.locator("#ap-description").inputValue(),
      "Visible typed text",
    );
  }
  check("input text and caret remain readable in dark and light themes");

  await page
    .locator("#ap-description")
    .fill("Synthetic action <script>not executable</script>");
  await page.locator("#ap-save").click();
  await page
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  const savedUrl = page.url();
  assert.match(savedUrl, /record=/);
  check("description-only save and keyboard tabs");
  await page.reload();
  await page
    .locator("#ap-editor-title")
    .getByText("Edit action", { exact: true })
    .waitFor();
  assert.equal(
    await page.locator("#ap-description").inputValue(),
    "Synthetic action <script>not executable</script>",
  );
  check("reopen exact saved action after reload");
  await page.locator("#ap-review").selectOption("date");
  await page.locator("#ap-review_date").fill("unfinished review text");
  await page
    .locator("#ap-purpose")
    .fill("Optional purpose deliberately excluded");
  await page.locator("#ap-save").click();
  await page
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  check("unfinished review survives save");
  await page.locator("#ap-start").fill("Next Monday");
  await page.locator("#ap-frequency").fill("Four evenings a week");
  await page.locator("#ap-tracking").fill("Tick each walk on my calendar");
  await page.locator("#ap-goal").fill("Walk comfortably for twenty minutes");
  await page
    .locator("#ap-support")
    .evaluate((e) => (e.closest("details").open = true));
  await page.locator("#ap-support").fill("SUPPORT_PRIVATE_CANARY");
  await page
    .locator("#ap-backup")
    .evaluate((e) => (e.closest("details").open = true));
  await page.locator("#ap-backup").fill("Indoor walk if it rains");
  await page.locator("#ap-question").fill("QUESTION_PRIVATE_CANARY");
  await page.locator("#ap-discussion").selectOption("agreed");
  await page.locator("#ap-save").click();
  await page
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  await page.reload();
  await page.locator("#ap-start").waitFor();
  assert.equal(await page.locator("#ap-start").inputValue(), "Next Monday");
  assert.equal(
    await page.locator("#ap-frequency").inputValue(),
    "Four evenings a week",
  );
  assert.equal(
    await page.locator("#ap-backup").inputValue(),
    "Indoor walk if it rains",
  );
  assert.equal(await page.locator("#ap-discussion").inputValue(), "agreed");
  check("SMARTER details and reported agreement persist on reopen");

  await page.locator("#tab-carry").click();
  await page.locator("[name=output][value=purpose]").uncheck();
  await page.locator("[name=output][value=support]").uncheck();
  await page.locator("[name=output][value=question]").uncheck();
  await page.locator("#ap-preview-output").click();
  await page.locator("#ap-output").waitFor({ state: "visible" });
  const outputText = await page.locator("#ap-output").innerText();
  assert.match(outputText, /Review arrangement not completed/);
  assert.doesNotMatch(
    outputText,
    /Optional purpose|unfinished review text|SUPPORT_PRIVATE_CANARY|QUESTION_PRIVATE_CANARY/,
  );
  assert.match(outputText, /Indoor walk if it rains/);
  assert.match(outputText, /Agreement reported by the customer/);
  check("selected output excludes deselected and unfinished content");
  const downloading = page.waitForEvent("download");
  await page.locator("#ap-download").click();
  const download = await downloading;
  const html = await readFile(await download.path(), "utf8");
  assert.match(
    html,
    /Synthetic action &lt;script&gt;not executable&lt;\/script&gt;/,
  );
  assert.doesNotMatch(
    html,
    /Optional purpose|unfinished review text|SUPPORT_PRIVATE_CANARY|QUESTION_PRIVATE_CANARY|<script>/,
  );
  assert.match(
    await page.locator("#ap-output-status").textContent(),
    /Confirmed snapshot/,
  );
  check(
    "framework confirmation and HTML download contain only selected information",
  );
  await page.evaluate(() => {
    window.print = () => window.dispatchEvent(new Event("beforeprint"));
  });
  await page.locator("#ap-print").click();
  await page.waitForFunction(() =>
    document
      .getElementById("ap-print-document")
      .textContent.includes("Synthetic action"),
  );
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.locator(".app").isVisible(), false);
  assert.equal(await page.locator("#ap-print-document").isVisible(), true);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  assert.equal(await page.locator("#ap-print-document").textContent(), "");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  assert.match(
    await page.locator("#ap-print-document").textContent(),
    /Confirm your selected/,
  );
  await page.emulateMedia({ media: "screen" });
  await page.locator("#ap-print").click();
  await page.waitForFunction(() =>
    document
      .getElementById("ap-print-document")
      .textContent.includes("Synthetic action"),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  check(
    "print isolation, cancel cleanup, native-print guidance and repeat delivery",
  );
  await page.locator("#tab-do").click();
  const other = await context.newPage();
  await other.goto(savedUrl);
  await other
    .locator("#ap-editor-title")
    .getByText("Edit action", { exact: true })
    .waitFor();
  await page.locator("#ap-purpose").fill("First tab purpose");
  await page.locator("#ap-save").click();
  await page
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  await other.locator("#ap-purpose").fill("Second tab purpose");
  await other.locator("#ap-save").click();
  await other.locator("#ap-conflict").waitFor({ state: "visible" });
  assert.equal(
    await other.locator("#ap-purpose").inputValue(),
    "Second tab purpose",
  );
  await other.locator("#ap-rebase").click();
  await other.locator("#ap-save").click();
  await other
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  check("two-tab conflict preserves edits and explicit new revision");
  await other.close();
  await page.reload();
  await page
    .locator("#ap-editor-title")
    .getByText("Edit action", { exact: true })
    .waitFor();
  const priorVersions = await (
    await page.request.get(
      origin +
        "/pilot/api/versions?workspace=synthetic-prevent&record=" +
        new URL(page.url()).searchParams.get("record"),
    )
  ).json();
  let intercepted = false;
  await page.route("**/pilot/api/save", async (route) => {
    if (!intercepted) {
      intercepted = true;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await page.locator("#ap-purpose").fill("Lost acknowledgement");
  await page.locator("#ap-save").click();
  await page.locator("#ap-retry").waitFor({ state: "visible" });
  await page.locator("#ap-retry").click();
  await page
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  const record = new URL(page.url()).searchParams.get("record"),
    versions = await (
      await page.request.get(
        origin +
          "/pilot/api/versions?workspace=synthetic-prevent&record=" +
          record,
      )
    ).json();
  assert.equal(versions.length, priorVersions.length + 1);
  check("lost save acknowledgement retries without duplicate revision");
  await page.unroute("**/pilot/api/save");
  let releaseSave, saveReached;
  const saveGate = new Promise((ok) => (releaseSave = ok)),
    reached = new Promise((ok) => (saveReached = ok));
  await page.route("**/pilot/api/save", async (route) => {
    saveReached();
    await saveGate;
    await route.continue();
  });
  await page.locator("#ap-purpose").fill("Text submitted");
  await page.locator("#ap-save").click();
  await reached;
  await page.locator("#ap-purpose").fill("Newer text while saving");
  releaseSave();
  await page
    .getByText("Saved earlier edits. Newer edits are not saved yet.", {
      exact: true,
    })
    .waitFor();
  assert.equal(
    await page.locator("#ap-purpose").inputValue(),
    "Newer text while saving",
  );
  await page.unroute("**/pilot/api/save");
  await page.locator("#ap-save").click();
  await page
    .getByText("Saved to the local synthetic Records store", { exact: true })
    .waitFor();
  check("editing during save preserves newer unsaved text");
  let releaseOutput, outputReached;
  const outputGate = new Promise((ok) => (releaseOutput = ok)),
    outputStarted = new Promise((ok) => (outputReached = ok));
  await page.route("**/pilot/api/output", async (route) => {
    const response = await route.fetch();
    outputReached();
    await outputGate;
    await route.fulfill({ response });
  });
  await page.locator("#tab-carry").click();
  await page.locator("#ap-preview-output").click();
  await outputStarted;
  await page.locator("[name=output][value=review]").uncheck();
  releaseOutput();
  await page.waitForResponse("**/pilot/api/output");
  assert.equal(await page.locator("#ap-print").isDisabled(), true);
  assert.equal(await page.locator("#ap-output").isVisible(), false);
  check("late preview cannot restore deselected output");
  await page.unroute("**/pilot/api/output");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator("#mb").click();
  assert.equal(await page.locator("#mainwrap").evaluate((e) => e.inert), true);
  const focusables = page.locator("#sb a, #sb button");
  await focusables.last().focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await focusables.first().evaluate((e) => e === document.activeElement),
    true,
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#sb").evaluate((e) => e.inert), true);
  await page.waitForFunction(
    () => document.getElementById("sb").getBoundingClientRect().right <= 0,
  );
  assert.equal(await page.evaluate(() => document.activeElement.id), "mb");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  check("mobile drawer focus trap, inert, Escape, focus return and page width");
  await page.locator("#tab-do").click();
  await page.locator("#ap-description").fill("Unsaved change");
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  assert.match(
    await page.locator("#ap-print-document").textContent(),
    /Confirm your selected Action Plan output first/,
  );
  check("unsaved edit clears printable output");
  const shot = join(root, "test-results/action-plan");
  await mkdir(shot, { recursive: true });
  await page.evaluate(() => (document.querySelector(".scroll").scrollTop = 0));
  await page.screenshot({ path: join(shot, "mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.evaluate(() => (document.querySelector(".scroll").scrollTop = 0));
  await page.screenshot({ path: join(shot, "desktop.png"), fullPage: true });
  assert.deepEqual(errors, []);
  check("no uncaught browser script errors");
  console.log(
    JSON.stringify({
      checks: count,
      browser: await browser.version(),
      real_browser: true,
      synthetic_only: true,
      native_print_dialog_tested: false,
      screen_reader_tested: false,
    }),
  );
} finally {
  await browser?.close();
  server.kill();
  await new Promise((ok) => server.once("exit", ok));
  await rm(directory, { recursive: true, force: true });
}
