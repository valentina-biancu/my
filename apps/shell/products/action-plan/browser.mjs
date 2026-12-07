const $ = (id) => document.getElementById(id),
  root = document.querySelector(".ap"),
  form = $("ap-form");
const workspace = root.dataset.workspace;
let saved = null,
  pending = null,
  dirty = false,
  busy = false,
  conflict = null,
  output = null,
  baseline = "",
  outputGeneration = 0;
const status = (s) => ($("ap-status").textContent = s);
function clearOutput() {
  outputGeneration++;
  output = null;
  $("ap-output").hidden = true;
  $("ap-output").replaceChildren();
  $("ap-print").disabled = $("ap-download").disabled = true;
  $("ap-print-document").replaceChildren();
}
function showTab(id, focus = false) {
  document.querySelectorAll("[data-tab]").forEach((t) => {
    const on = t.dataset.tab === id;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    if (on && focus) t.focus();
  });
  document
    .querySelectorAll(".ap [role=tabpanel]")
    .forEach((p) => (p.hidden = p.id !== "panel-" + id));
}
const tabs = [...document.querySelectorAll("[data-tab]")];
tabs.forEach((tab, i) => {
  tab.onclick = () => showTab(tab.dataset.tab);
  tab.onkeydown = (e) => {
    const n =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? tabs.length - 1
          : e.key === "ArrowRight"
            ? (i + 1) % tabs.length
            : e.key === "ArrowLeft"
              ? (i + tabs.length - 1) % tabs.length
              : null;
    if (n !== null) {
      e.preventDefault();
      showTab(tabs[n].dataset.tab, true);
    }
  };
});
document.querySelector("[data-open-do]").onclick = () => {
  showTab("do");
  $("ap-description").focus();
};
function visibility() {
  const d = form.elements.discussion.value,
    r = form.elements.review.value,
    e = form.elements.effective.value;
  $("ap-discussion-fields").hidden = d !== "discussed";
  $("ap-review-date-fields").hidden = !["date", "appointment"].includes(r);
  $("ap-review-detail-fields").hidden = ![
    "event",
    "appointment",
    "date",
  ].includes(r);
  $("ap-effective-date-fields").hidden = e !== "date";
}
function value() {
  const f = Object.fromEntries(new FormData(form));
  return {
    description: f.description,
    purpose: f.purpose,
    source: { kind: f.source, detail: f.source_detail },
    discussion: {
      state: f.discussion,
      outcome: f.discussion === "discussed" ? f.outcome : "not_recorded",
      who: f.discussion === "discussed" ? f.who : "",
      when: f.discussion === "discussed" ? f.when : "",
    },
    progress: f.progress,
    review: {
      kind: f.review,
      date: ["date", "appointment"].includes(f.review) ? f.review_date : "",
      detail: ["date", "appointment", "event"].includes(f.review)
        ? f.review_detail
        : "",
    },
    effective: {
      kind: f.effective,
      date: f.effective === "date" ? f.effective_date : "",
    },
  };
}
function fill(s) {
  const a = s?.action ?? {
    description: "",
    purpose: "",
    source: { kind: "not_recorded", detail: "" },
    discussion: {
      state: "not_recorded",
      outcome: "not_recorded",
      who: "",
      when: "",
    },
    progress: "exploring",
    review: { kind: "none", date: "", detail: "" },
    effective: { kind: "recorded", date: "" },
  };
  const fields = {
    description: a.description,
    purpose: a.purpose,
    source: a.source.kind,
    source_detail: a.source.detail,
    discussion: a.discussion.state,
    outcome: a.discussion.outcome,
    who: a.discussion.who,
    when: a.discussion.when,
    progress: a.progress,
    review: a.review.kind,
    review_date: a.review.date,
    review_detail: a.review.detail,
    effective: a.effective.kind,
    effective_date: a.effective.date,
  };
  for (const [k, v] of Object.entries(fields)) form.elements[k].value = v;
  saved = s;
  pending = null;
  dirty = false;
  conflict = null;
  baseline = JSON.stringify(value());
  $("ap-conflict").hidden = true;
  $("ap-retry").hidden = true;
  $("ap-error").textContent = "";
  $("ap-editor-title").textContent = s ? "Edit action" : "Record an action";
  status(s ? "Saved version loaded" : "Not saved yet");
  clearOutput();
  visibility();
}
form.addEventListener("input", () => {
  dirty = JSON.stringify(value()) !== baseline;
  status(dirty ? "Unsaved changes" : "Saved version loaded");
  clearOutput();
});
form.addEventListener("change", () => {
  visibility();
  dirty = JSON.stringify(value()) !== baseline;
  clearOutput();
});
async function api(path, body) {
  const response = await fetch("/pilot/api/" + path, {
    method: body ? "POST" : "GET",
    headers: body
      ? { "Content-Type": "application/json", "X-Pilot-Request": "action-plan" }
      : {},
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = await response.json();
  if (!response.ok) throw Object.assign(new Error(json.code), json);
  return json;
}
const query = (record, version = null) =>
  new URLSearchParams({ workspace, record, ...(version ? { version } : {}) });
async function read(record, version = null) {
  return api("read?" + query(record, version));
}
async function history() {
  const container = $("ap-history");
  container.replaceChildren();
  if (!saved) {
    container.textContent = "Save an action to start its history.";
    return;
  }
  let versions;
  try {
    versions = await api("versions?" + query(saved.record_id));
  } catch {
    container.textContent = "History is temporarily unavailable.";
    return;
  }
  for (const version of versions) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.textContent = "View revision " + (versions.indexOf(version) + 1);
    b.onclick = async () => {
      try {
        const old = await read(saved.record_id, version);
        const pre = document.createElement("pre");
        pre.textContent =
          "Historical revision · recorded " +
          old.recorded_at +
          "\n\n" +
          Object.entries(old.action)
            .filter(([k]) => k !== "schema_version")
            .map(
              ([k, v]) =>
                k.replaceAll("_", " ") +
                ": " +
                (typeof v === "object"
                  ? Object.values(v).filter(Boolean).join(" · ")
                  : v),
            )
            .join("\n");
        container.querySelector("pre")?.remove();
        container.append(pre);
      } catch {
        container.textContent =
          "History is unavailable. Try opening the action again.";
      }
    };
    container.append(b);
  }
}
async function load(record) {
  if (busy || pending) {
    $("ap-error").textContent =
      "Resolve the pending save before opening another action.";
    return;
  }
  if (
    dirty &&
    !confirm("You have unsaved changes. Discard them and open this action?")
  )
    return;
  const s = await read(record);
  fill(s);
  window.history.replaceState(
    null,
    "",
    "?record=" + encodeURIComponent(record),
  );
  await historyList();
  showTab("do");
  $("ap-description").focus();
}
// Keep browser history and revision history distinct.
const historyList = history;
async function list() {
  const container = $("ap-list");
  try {
    const rows = await api("list?workspace=" + encodeURIComponent(workspace));
    container.replaceChildren();
    if (!rows.length) {
      container.textContent = "No saved actions yet.";
      return;
    }
    for (const row of rows) {
      const div = document.createElement("div");
      div.className = "ap-action-row";
      const label = document.createElement("span");
      label.textContent = row.action.description;
      const b = document.createElement("button");
      b.className = "btn";
      b.textContent = "Open";
      b.onclick = () =>
        load(row.record_id).catch(() => {
          $("ap-error").textContent = "This action could not be opened.";
        });
      div.append(label, b);
      container.append(div);
    }
  } catch {
    container.textContent =
      "Saved actions could not be loaded. Reload to try again.";
  }
}
async function performSave() {
  if (busy) return;
  busy = true;
  $("ap-save").disabled = true;
  status("Saving…");
  $("ap-error").textContent = "";
  try {
    const result = await api("save", {
      command_id: pending.command_id,
      record_id: pending.record_id,
      expected_version_id: pending.expected_version_id,
      action: pending.action,
      workspace_id: workspace,
    });
    const current = await read(result.record_id, result.version_id);
    const unchanged = JSON.stringify(value()) === pending.editorFingerprint;
    if (unchanged) fill(current);
    else {
      saved = current;
      baseline = pending.editorFingerprint;
      pending = null;
      dirty = true;
      status("Saved earlier edits. Newer edits are not saved yet.");
    }
    window.history.replaceState(
      null,
      "",
      "?record=" + encodeURIComponent(result.record_id),
    );
    await list();
    await historyList();
    $("ap-retry").hidden = true;
    if (unchanged) status("Saved to the local synthetic Records store");
  } catch (e) {
    if (e.code === "VERSION_CONFLICT") {
      pending = null;
      try {
        conflict = await read(saved.record_id);
      } catch {
        $("ap-error").textContent =
          "The newer version could not be loaded. Your edits remain here; try saving again when the connection returns.";
        status("Not saved");
        return;
      }
      $("ap-conflict-saved").textContent = JSON.stringify(
        conflict.action,
        null,
        2,
      );
      $("ap-conflict").hidden = false;
      $("ap-conflict").focus();
      status("Not saved — review the newer version");
    } else {
      if (e.code === "ACTION_INVALID") {
        pending = null;
      }
      $("ap-error").textContent =
        e.code === "ACTION_INVALID"
          ? "Check " +
            (e.field ?? "the action") +
            ". Your edits have not been lost."
          : "Save was not confirmed. Your edits are still here. Retry the same save before starting another.";
      $("ap-retry").hidden = !pending;
      status("Save not confirmed");
    }
  } finally {
    busy = false;
    $("ap-save").disabled = false;
  }
}
form.onsubmit = (e) => {
  e.preventDefault();
  if (busy) return;
  if (pending) {
    $("ap-error").textContent =
      "Retry the unconfirmed save first. Newer edits will stay in the editor.";
    return;
  }
  if (!form.elements.description.value.trim()) {
    $("ap-error").textContent = "Describe the action before saving.";
    $("ap-description").focus();
    return;
  }
  if (saved && !dirty) {
    status("No changes to save");
    return;
  }
  const action = value();
  pending = {
    command_id: crypto.randomUUID(),
    record_id: saved?.record_id ?? null,
    expected_version_id: saved?.version_id ?? null,
    action,
    editorFingerprint: JSON.stringify(action),
  };
  performSave();
};
$("ap-retry").onclick = () => {
  if (pending) performSave();
};
$("ap-use-saved").onclick = () => {
  if (
    conflict &&
    confirm("Replace your unsaved edits with the saved version?")
  ) {
    fill(conflict);
    historyList();
  }
};
$("ap-rebase").onclick = () => {
  if (!conflict) return;
  saved = conflict;
  conflict = null;
  pending = null;
  dirty = true;
  $("ap-conflict").hidden = true;
  status("Your text is ready to review. Save when you are satisfied.");
  $("ap-description").focus();
};
$("ap-new").onclick = () => {
  if (busy || pending) {
    $("ap-error").textContent = "Resolve the pending save first.";
    return;
  }
  if (dirty && !confirm("Discard unsaved changes and start a new action?"))
    return;
  fill(null);
  window.history.replaceState(null, "", location.pathname);
  historyList();
  $("ap-description").focus();
};
function renderOutput(target, model) {
  target.replaceChildren();
  const h = document.createElement("h1");
  h.textContent = model.title;
  target.append(h);
  const dl = document.createElement("dl");
  for (const [key, value] of Object.entries(model)) {
    if (key === "title") continue;
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = key.replaceAll("_", " ");
    dd.textContent =
      typeof value === "object"
        ? Object.entries(value)
            .map(([k, v]) => `${k}: ${v}`)
            .join("\n")
        : value;
    dl.append(dt, dd);
  }
  target.append(dl);
}
document
  .querySelectorAll("[name=output]")
  .forEach((c) => (c.onchange = clearOutput));
$("ap-preview-output").onclick = async () => {
  clearOutput();
  if (!saved || dirty || pending) {
    $("ap-output-status").textContent =
      "Save your changes or open a saved action before preparing an output.";
    return;
  }
  const generation = outputGeneration;
  try {
    const prepared = await api("output", {
      workspace_id: workspace,
      record_id: saved.record_id,
      version_id: saved.version_id,
      fields: [...document.querySelectorAll("[name=output]:checked")].map(
        (x) => x.value,
      ),
    });
    if (generation !== outputGeneration) return;
    output = prepared;
    renderOutput($("ap-output"), output);
    $("ap-output").hidden = false;
    $("ap-print").disabled = $("ap-download").disabled = false;
    $("ap-output-status").textContent =
      "Selected saved version ready. Review it before printing or downloading.";
  } catch {
    $("ap-output-status").textContent =
      "This output could not be prepared. No information has been released.";
  }
};
// Move the print document outside the shell; print CSS excludes all other content.
document.body.append($("ap-print-document"));
function preparePrint() {
  const p = $("ap-print-document");
  if (output && !dirty && !pending) {
    renderOutput(p, output);
  } else {
    p.replaceChildren();
    const h = document.createElement("h1");
    h.textContent = "Choose your Action Plan output first";
    const t = document.createElement("p");
    t.textContent =
      "In Carry, preview the selected saved information, then print.";
    p.append(h, t);
  }
}
window.addEventListener("beforeprint", preparePrint);
window.addEventListener("afterprint", () => {
  $("ap-print-document").replaceChildren();
});
$("ap-print").onclick = () => {
  preparePrint();
  window.print();
};
$("ap-download").onclick = () => {
  if (!output || dirty || pending) return;
  const u = URL.createObjectURL(
      new Blob([JSON.stringify(output, null, 2)], { type: "application/json" }),
    ),
    a = document.createElement("a");
  a.href = u;
  a.download = "heartfirst-action-plan-selected.json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};
window.addEventListener("beforeunload", (e) => {
  if (dirty || pending || busy) {
    e.preventDefault();
    e.returnValue = "";
  }
});
document.addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (
    a &&
    !a.hash &&
    (dirty || pending || busy) &&
    !confirm("Your changes are not confirmed saved. Leave anyway?")
  )
    e.preventDefault();
});
fill(null);
await list();
const initial = new URLSearchParams(location.search).get("record");
if (initial) {
  try {
    const s = await read(initial);
    fill(s);
    await historyList();
    showTab("do");
  } catch {
    $("ap-error").textContent =
      "The requested action is unavailable. No other action was opened.";
  }
}
