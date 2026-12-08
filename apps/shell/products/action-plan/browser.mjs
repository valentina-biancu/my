const PLANNING_FIELDS = [
  "start",
  "frequency",
  "target",
  "baseline",
  "task",
  "tracking",
  "goal",
  "enjoyment",
  "resources",
  "support",
  "manageable",
  "barrier",
  "backup",
  "question",
];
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
  outputGeneration = 0,
  rows = [],
  selectedRecords = new Set(),
  purpose = "health_team_discussion",
  outputBusy = false,
  delivered = null;
const status = (s) => ($("ap-status").textContent = s);
function clearOutput() {
  outputGeneration++;
  output = null;
  delivered = null;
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
function editor(on) {
  $("ap-editor").hidden = !on;
  $("ap-plan-list").hidden = on;
}
for (const button of document.querySelectorAll("[data-open-do]"))
  button.onclick = () => {
    showTab("do");
    if (button.dataset.openDo === "look") {
      editor(false);
      return;
    }
    if (busy || pending || dirty) {
      editor(true);
      return;
    }
    fill(null);
    editor(true);
    if (button.dataset.openDo === "chosen") form.elements.source.value = "self";
    if (button.dataset.openDo === "discussed") {
      form.elements.source.value = "health_team";
      form.elements.discussion.value = "discussed";
    }
    baseline = JSON.stringify(value());
    visibility();
    $("ap-description").focus();
  };
$("ap-plan-back").onclick = () => {
  editor(false);
  list();
};
function visibility() {
  const d = form.elements.discussion.value,
    r = form.elements.review.value,
    e = form.elements.effective.value;
  $("ap-discussion-fields").hidden = !["discussed", "agreed"].includes(d);
  form.elements.outcome.closest("label").hidden = d === "agreed";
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
    planning: Object.fromEntries(PLANNING_FIELDS.map((k) => [k, f[k] ?? ""])),
    source: { kind: f.source, detail: f.source_detail },
    discussion: {
      state: f.discussion === "agreed" ? "discussed" : f.discussion,
      outcome:
        f.discussion === "agreed"
          ? "agreement"
          : f.discussion === "discussed"
            ? f.outcome
            : "not_recorded",
      who: ["discussed", "agreed"].includes(f.discussion) ? f.who : "",
      when: ["discussed", "agreed"].includes(f.discussion) ? f.when : "",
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
    ...Object.fromEntries(
      PLANNING_FIELDS.map((k) => [k, a.planning?.[k] ?? ""]),
    ),
    description: a.description,
    purpose: a.purpose,
    source: a.source.kind,
    source_detail: a.source.detail,
    discussion:
      a.discussion.state === "discussed" && a.discussion.outcome === "agreement"
        ? "agreed"
        : a.discussion.state,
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
  editor(true);
  $("ap-description").focus();
}
// Keep browser history and revision history distinct.
const historyList = history;
async function list() {
  const container = $("ap-list");
  try {
    rows = await api("list?workspace=" + encodeURIComponent(workspace));
    renderSelections();
    container.replaceChildren();
    if (!rows.length) {
      container.textContent = "No saved actions yet.";
      return;
    }
    const today = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const group = (r) => {
      const a = r.action;
      if (["completed", "stopped"].includes(a.progress)) return 4;
      if (
        a.progress !== "exploring" &&
        ["date", "appointment"].includes(a.review.kind) &&
        /^\d{4}-\d{2}-\d{2}$/.test(a.review.date) &&
        Number.isFinite(Date.parse(a.review.date)) &&
        new Date(a.review.date).toISOString().slice(0, 10) === a.review.date &&
        a.review.date < today
      )
        return 0;
      return ["underway", "paused"].includes(a.progress)
        ? 1
        : a.progress === "planned"
          ? 2
          : 3;
    };
    const groups = [
      "Review date passed",
      "Underway and paused",
      "Planned",
      "Exploring",
      "Completed or stopped",
    ];
    groups.forEach((name, index) => {
      const items = rows
        .filter((r) => group(r) === index)
        .sort(
          (a, b) =>
            (a.action.review.date || "9999").localeCompare(
              b.action.review.date || "9999",
            ) || a.recorded_at.localeCompare(b.recorded_at),
        );
      if (!items.length) return;
      const h = document.createElement("h3");
      h.className = "ap-group";
      h.textContent = name;
      container.append(h);
      for (const row of items) {
        const div = document.createElement("article");
        div.className = "ap-action-row";
        const content = document.createElement("div"),
          label = document.createElement("strong"),
          meta = document.createElement("p");
        label.textContent = row.action.description;
        meta.className = "note";
        meta.textContent =
          row.action.progress +
          " · " +
          row.action.discussion.state.replaceAll("_", " ") +
          (row.action.purpose ? " · " + row.action.purpose : "");
        content.append(label, meta);
        const b = document.createElement("button");
        b.className = "btn";
        b.textContent = "Edit";
        b.onclick = () =>
          load(row.record_id).catch(() => {
            $("ap-error").textContent = "This action could not be opened.";
          });
        div.append(content, b);
        container.append(div);
      }
    });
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
    selectedRecords.add(result.record_id);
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
  editor(true);
  window.history.replaceState(null, "", location.pathname);
  historyList();
  $("ap-description").focus();
};
function renderSelections() {
  const box = $("ap-output-actions");
  box.replaceChildren();
  if (!rows.length) {
    box.textContent = "Save an action first.";
    return;
  }
  for (const row of rows) {
    const label = document.createElement("label");
    label.className = "ap-choice ap-action-choice";
    const c = document.createElement("input");
    c.type = "checkbox";
    c.checked = selectedRecords.has(row.record_id);
    c.dataset.outputRecord = row.record_id;
    c.onchange = () => {
      c.checked
        ? selectedRecords.add(row.record_id)
        : selectedRecords.delete(row.record_id);
      clearOutput();
    };
    label.append(c, document.createTextNode(row.action.description));
    box.append(label);
  }
}
for (const b of document.querySelectorAll("[data-purpose]"))
  b.onclick = () => {
    purpose = b.dataset.purpose;
    document
      .querySelectorAll("[data-purpose]")
      .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    selectedRecords = new Set(
      rows
        .filter(
          (r) =>
            purpose === "personal_review" ||
            !["exploring", "completed", "stopped"].includes(r.action.progress),
        )
        .map((r) => r.record_id),
    );
    document
      .querySelectorAll("[name=output]")
      .forEach(
        (c) =>
          (c.checked =
            purpose !== "family_conversation" || c.value === "purpose"),
      );
    clearOutput();
    renderSelections();
  };
function renderModel(target, model) {
  target.replaceChildren();
  const h = document.createElement("h1");
  h.textContent = model.title;
  target.append(h);
  const intro = document.createElement("p");
  intro.textContent = model.snapshot_warning;
  target.append(intro);
  for (const row of model.items) {
    const section = document.createElement("section"),
      dl = document.createElement("dl"),
      heading = document.createElement("h2");
    heading.textContent = "Selected action";
    section.append(heading);
    for (const unit of row.units) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = unit.label;
      dd.textContent = unit.text;
      dl.append(dt, dd);
    }
    section.append(dl);
    target.append(section);
  }
  const foot = document.createElement("p");
  foot.textContent =
    "Prepared " +
    (model.prepared_at || "now") +
    " · customer-reported information";
  target.append(foot);
}
function fromPreview(m) {
  return {
    title: m.title,
    snapshot_warning: m.snapshot_warning,
    prepared_at: m.artefact_disclosure.generated_at,
    items: m.ordered_sections
      .flatMap((s) => s.records)
      .map((r) => ({
        version_id: r.record_version_id,
        units: r.semantic_units,
      })),
  };
}
const outputCall = (operation, payload, extra = {}) =>
  api("output", { workspace_id: workspace, operation, payload, ...extra }).then(
    (x) => x.data,
  );
const outputError = (e) =>
  e.code === "OUTPUT_VERSION_CONFLICT"
    ? "An action changed after preview. Preview again and check it before confirming."
    : e.code === "OUTPUT_DELIVERY_LIMIT_REACHED" ||
        e.code === "OUTPUT_DELIVERY_EXPIRED"
      ? "This delivery has ended. Preview and confirm a fresh copy."
      : e.code === "OUTPUT_PREVIEW_EXPIRED"
        ? "This preview has expired. Prepare a fresh preview."
        : "The output was not confirmed. Your saved actions are unchanged. Retry, or prepare a fresh preview.";
document
  .querySelectorAll("[name=output]")
  .forEach((c) => (c.onchange = clearOutput));
$("ap-preview-output").onclick = async () => {
  clearOutput();
  if (dirty || pending) {
    $("ap-output-status").textContent =
      "Save your edits before preparing an output.";
    return;
  }
  if (!selectedRecords.size) {
    $("ap-output-status").textContent = "Select at least one saved action.";
    return;
  }
  const generation = outputGeneration,
    chosen = new Set(selectedRecords),
    fields = new Set(
      [...document.querySelectorAll("[name=output]:checked")].map(
        (x) => x.value,
      ),
    ),
    chosenPurpose = purpose;
  const current = () => generation === outputGeneration;
  try {
    const definitions = await outputCall("output_definition_list", {
      product_code: "prevent",
    });
    if (!current()) return;
    const definition = definitions.definitions.find(
      (d) => d.definition_code === "PRE_ACTION_PLAN",
    );
    if (!definition) throw Error("definition unavailable");
    const candidates = await outputCall("output_candidates", {
      product_grant_id: "output_grant_" + workspace,
      definition_version_id: definition.definition_version_id,
      purpose_code: chosenPurpose,
      format_profile: "print",
      review_window_version_id: null,
      review_event_version_id: null,
      operation_nonce: crypto.randomUUID(),
    });
    if (!current()) return;
    if (
      [...chosen].some(
        (id) => !candidates.eligible_versions.some((r) => r.record_id === id),
      )
    )
      throw Error("selection unavailable");
    const optional = [
      ...PLANNING_FIELDS,
      "purpose",
      "source_detail",
      "discussion_detail",
      "review",
      "effective",
    ];
    const choices = candidates.eligible_versions
      .filter((r) => chosen.has(r.record_id))
      .map((r) => {
        const excluded = optional
          .filter((f) => !fields.has(f))
          .map((f) => "ap_" + r.record_id + "_" + f);
        return {
          record_id: r.record_id,
          record_version_id: r.record_version_id,
          choice: excluded.length ? "include_redacted" : "include",
          semantic_unit_ids: excluded,
          redaction_reason_code: excluded.length ? "user_choice" : null,
        };
      });
    const prepared = await outputCall("output_preview", {
      candidate_set_id: candidates.candidate_set_id,
      purpose_code: chosenPurpose,
      format_profile: "print",
      choices,
      optional_section_choices: [],
      marked_history_choices: [],
      identity_sheet: { choice: "exclude", selected_field_ids: [] },
      permission_confirmation_id: null,
      locale: "en-GB",
      date_zone: "Europe/Rome",
      operation_nonce: crypto.randomUUID(),
    });
    if (!current()) return;
    output = { ...prepared, command: crypto.randomUUID(), receipt: null };
    renderModel($("ap-output"), fromPreview(prepared.semantic_preview_model));
    $("ap-output").hidden = false;
    $("ap-print").disabled = $("ap-download").disabled = false;
    $("ap-output-status").textContent =
      "Preview ready. Confirm and print or download this selection. Later edits will not rewrite the confirmed snapshot.";
  } catch (e) {
    if (current()) $("ap-output-status").textContent = outputError(e);
  }
};
// Confirmation and delivery are performed behind the chosen print/download action.
async function deliver(kind) {
  if (!output || dirty || pending || outputBusy) return;
  outputBusy = true;
  const prepared = output,
    generation = outputGeneration;
  try {
    if (!prepared.receipt)
      prepared.receipt = await outputCall(
        "output_confirmation",
        {
          output_preview_token: prepared.output_preview_token,
          explicit_confirmation: true,
        },
        { idempotency_key: prepared.command },
      );
    if (generation !== outputGeneration) return;
    if (!prepared.receipt.delivery_handle) throw Error("still processing");
    const receipt = prepared.receipt;
    const result = await outputCall(
      kind === "print" ? "output_print_view" : "output_delivery",
      { delivery_handle: receipt.delivery_handle },
      { output_snapshot_id: receipt.output_snapshot_id },
    );
    if (generation !== outputGeneration) return;
    delivered = JSON.parse(result.artefact.visible_text);
    renderModel($("ap-output"), delivered);
    $("ap-output-status").textContent =
      "Confirmed snapshot " +
      receipt.output_snapshot_id +
      ". Saved action versions remain unchanged.";
    if (kind === "print") {
      preparePrint();
      window.print();
    } else {
      const u = URL.createObjectURL(
          new Blob([result.artefact.html], { type: "text/html" }),
        ),
        a = document.createElement("a");
      a.href = u;
      a.download = "heartfirst-action-plan-selected.html";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
    await outputCall(
      "output_delivery_acknowledgement",
      {
        delivery_handle: receipt.delivery_handle,
        acknowledgement:
          kind === "print" ? "print_view_opened" : "download_started",
      },
      { output_snapshot_id: receipt.output_snapshot_id },
    ).catch(() => {});
  } catch (e) {
    if (generation === outputGeneration) {
      delivered = null;
      $("ap-print-document").replaceChildren();
      $("ap-output-status").textContent = outputError(e);
    }
  } finally {
    outputBusy = false;
  }
}
document.body.append($("ap-print-document"));
function preparePrint() {
  const p = $("ap-print-document");
  if (delivered && !dirty && !pending) renderModel(p, delivered);
  else {
    p.replaceChildren();
    const h = document.createElement("h1");
    h.textContent = "Confirm your selected Action Plan output first";
    const t = document.createElement("p");
    t.textContent =
      "In Print, preview the selected saved information, then choose Confirm and print.";
    p.append(h, t);
  }
}
window.addEventListener("beforeprint", preparePrint);
window.addEventListener("afterprint", () => {
  $("ap-print-document").replaceChildren();
  delivered = null;
});
$("ap-print").onclick = () => deliver("print");
$("ap-download").onclick = () => deliver("download");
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
    editor(true);
    selectedRecords.add(s.record_id);
    renderSelections();
  } catch {
    $("ap-error").textContent =
      "The requested action is unavailable. No other action was opened.";
  }
}
