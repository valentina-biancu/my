// Local synthetic harness only. Never imported by worker/index.mjs.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { navigatorPage, returns } from "../ui/navigator.mjs";
import { actionPlanBody } from "../products/action-plan/view.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2),
  arg = (name) => args[args.indexOf(name) + 1];
if (!args.includes("--synthetic") || !args.includes("--records-root"))
  throw Error(
    "Use --synthetic --records-root <Records checkout>. Synthetic data only.",
  );
const recordsRoot = resolve(arg("--records-root")),
  port = Number(args.includes("--port") ? arg("--port") : 4317);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error("Invalid local port");
const origin = `http://127.0.0.1:${port}`;
const directory = resolve(
  args.includes("--data-dir")
    ? arg("--data-dir")
    : join(here, "../../../.pilot-synthetic"),
);
await mkdir(directory, { recursive: true });
const { createSyntheticRuntime } = await import(
  pathToFileURL(
    join(recordsRoot, "test-support/action-plan/synthetic-runtime.mjs"),
  )
);
const runtime = createSyntheticRuntime({ directory, syntheticOnly: true });
const purchases = [
  {
    purchase_id: "synthetic-prevent",
    offer_code: "prevent",
    name: "Prevent heart risk",
    payment_status: "paid",
    access_from: "2026-12-01T10:00:00.000Z",
    access_until: "2027-03-01T10:00:00.000Z",
    products: [{ code: "prevent", can_open: true }],
  },
];
const credential = "synthetic-session-only";
const page = (body, current = "/") =>
  navigatorPage({
    title: "Action Plan pilot",
    body,
    items: purchases,
    authenticated: true,
    current,
    preview: true,
    breadcrumbs: [
      ["/products", "My Products"],
      ["/w/synthetic-prevent", "Prevent"],
      [current, "Action Plan"],
    ],
    extraStyles: ["/pilot/style.css"],
    extraScripts: current.includes("/action-plan")
      ? ["/pilot/action-plan.mjs"]
      : [],
  });
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
const files = {
  "/style.css": "../ui/navigator.css",
  "/navigator.mjs": "../ui/browser.js.txt",
  "/pilot/style.css": "../products/action-plan/style.css",
  "/pilot/action-plan.mjs": "../products/action-plan/browser.mjs",
};
let queue = Promise.resolve(); // Fixture runtime is single-process, not a production concurrency adapter.
async function api(url, body) {
  const op = url.pathname.split("/").at(-1),
    workspace = body?.workspace_id ?? url.searchParams.get("workspace");
  if (!purchases.some((p) => p.purchase_id === workspace))
    return json({ code: "ACTION_UNAVAILABLE" }, 403);
  const req = {
    credential,
    workspace_id: workspace,
    record_id: body?.record_id ?? url.searchParams.get("record"),
    version_id: body?.version_id ?? url.searchParams.get("version") ?? null,
  };
  if (op === "list") {
    const rows = [];
    for (const r of runtime.list(workspace))
      rows.push(
        await runtime.service.read({
          ...req,
          record_id: r.record_id,
          version_id: r.version_id,
        }),
      );
    return json(rows);
  }
  if (op === "versions") {
    await runtime.service.read(req);
    return json(runtime.versions(req.record_id));
  }
  if (op === "read") return json(await runtime.service.read(req));
  if (op === "save")
    return json(await runtime.service.save({ ...body, credential }));
  if (op === "output")
    return json(await runtime.outputs.invoke({ ...body, credential }));
  return json({ code: "NOT_FOUND" }, 404);
}
const server = createServer(async (req, res) => {
  try {
    if (req.headers.host !== `127.0.0.1:${port}`) throw Error("host");
    const url = new URL(req.url, origin);
    let response;
    if (url.pathname.startsWith("/pilot/api/")) {
      const mutating = ["save", "output"].includes(
        url.pathname.split("/").at(-1),
      );
      if (req.method !== (mutating ? "POST" : "GET"))
        response = json({ code: "METHOD_NOT_ALLOWED" }, 405);
      else if (
        mutating &&
        (req.headers.origin !== origin ||
          req.headers["x-pilot-request"] !== "action-plan" ||
          req.headers["content-type"] !== "application/json")
      )
        response = json({ code: "ACTION_UNAVAILABLE" }, 403);
      else {
        let body;
        if (mutating) {
          const chunks = [];
          let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 32768) throw Error("large");
            chunks.push(chunk);
          }
          body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        }
        const task = queue.then(() => api(url, body));
        queue = task.catch(() => {});
        response = await task;
      }
    } else if (req.method !== "GET")
      response = json({ code: "METHOD_NOT_ALLOWED" }, 405);
    else if (files[url.pathname])
      response = new Response(
        await readFile(resolve(here, files[url.pathname])),
        {
          headers: {
            "Content-Type": url.pathname.endsWith(".css")
              ? "text/css"
              : "text/javascript",
          },
        },
      );
    else if (url.pathname === "/w/synthetic-prevent/action-plan")
      response = page(actionPlanBody(purchases[0]), url.pathname);
    else if (["/", "/products", "/w/synthetic-prevent"].includes(url.pathname))
      response = page(
        `<p class="ap-preview">Local integration pilot · Synthetic information only</p><h1 tabindex="-1">${url.pathname === "/" ? "My Navigator" : url.pathname === "/products" ? "My Products" : "Prevent heart risk"}</h1><p>This uses the existing My Navigator frame. Live sign-in is unchanged and is not simulated here.</p><section class="card"><h2>Action Plan</h2><p>Record an intention, save it, return to it and choose what to print.</p><a class="btn pr" href="/w/synthetic-prevent/action-plan">Open Action Plan</a></section>${returns()}`,
        url.pathname,
      );
    else if (url.pathname === "/records")
      response = page(
        "<h1>Records pilot</h1><p>Open Action Plan to read its saved synthetic revisions and prepare a selected output. The general Records interface is not replaced by this pilot.</p>" +
          returns(),
      );
    else if (url.pathname === "/help")
      response = page(
        "<h1>Pilot help</h1><p>Use invented information only. Saves persist in the local synthetic fixture directory. Stop the server to end this preview. No emails or live requests are sent.</p>" +
          returns(),
      );
    else response = page("<h1>Page unavailable</h1>" + returns());
    res.writeHead(response.status, {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      ...Object.fromEntries(response.headers),
    });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    const outputCode = /^OUTPUT_[A-Z_]+$/.test(error.code ?? "")
      ? error.code
      : null;
    const code =
      outputCode ??
      (["VERSION_CONFLICT", "IDEMPOTENCY_CONFLICT", "ACTION_INVALID"].includes(
        error.code,
      )
        ? error.code
        : "ACTION_UNAVAILABLE");
    res.writeHead(
      code.endsWith("CONFLICT") ? 409 : code === "ACTION_INVALID" ? 400 : 403,
      { "Content-Type": "application/json", "Cache-Control": "no-store" },
    );
    res.end(
      JSON.stringify({
        code,
        ...(code === "ACTION_INVALID" ? { field: error.field } : {}),
      }),
    );
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    `Synthetic Action Plan pilot: ${origin}\nNo real health information. No AWS, email or staging calls.`,
  ),
);
