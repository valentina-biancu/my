import { esc, dates, returns } from "../../ui/navigator.mjs";
const options = (items) =>
  items.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
const field = (name, label, body) =>
  `<label class="ap-field" for="ap-${name}"><span>${label}</span>${body}</label>`;
const input = (name, label, max = 2000) =>
  field(
    name,
    label,
    `<textarea id="ap-${name}" name="${name}" maxlength="${max}" rows="${max === 500 ? 3 : 2}"></textarea>`,
  );
const select = (name, label, items) =>
  field(
    name,
    label,
    `<select id="ap-${name}" name="${name}">${options(items)}</select>`,
  );
export function actionPlanBody(purchase) {
  return `<div class="ap" data-workspace="${esc(purchase.purchase_id)}"><p class="ap-preview">Local integration pilot · Synthetic information only · Not connected to your account</p><header class="ap-hero"><p class="ap-kicker">Prevent · Action Plan</p><h1 tabindex="-1">Your action, in your words</h1><p>Record what you intend to do, why it matters to you, and when you want to look again. You can start with one sentence.</p><div class="ap-meta"><div><b>Purpose</b><span>Make your intention clear</span></div><div><b>You leave with</b><span>A saved, revisable action</span></div><div><b>Saves to Records</b><span>Action and revision history</span></div><div><b>Content status</b><span>Pilot wording · not clinical guidance</span></div></div></header><details class="ap-context"><summary>${esc(purchase.name)} · purchase context</summary>${dates(purchase)}</details>
<nav class="ap-tabs" aria-label="Action Plan" role="tablist">${[
    ["start", "Start"],
    ["do", "Do"],
    ["carry", "Carry"],
  ]
    .map(
      ([id, label], i) =>
        `<button role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${id}">${label}</button>`,
    )
    .join("")}</nav>
<section role="tabpanel" id="panel-start" aria-labelledby="tab-start"><h2>Start with what matters to you</h2><p>An action can be something you have chosen, something discussed with your health team, or a possibility you are exploring. You do not need a completed medical history or an agreed plan to begin.</p><div class="ap-grid"><div class="card"><h3>One sentence is enough</h3><p>Only the description is needed to save. Add a purpose or review point when it is useful.</p><button class="btn pr" data-open-do>Record an action</button></div><div class="card"><h3>Your work stays yours</h3><p>Revising an action keeps its earlier versions. A new purchase does not automatically copy this work.</p></div></div><h2 class="ap-space">Saved actions</h2><div id="ap-list" aria-live="polite">Loading saved actions…</div></section>
<section role="tabpanel" id="panel-do" aria-labelledby="tab-do" hidden><div class="ap-section-head"><h2 id="ap-editor-title">Record an action</h2><button class="btn" id="ap-new">New action</button></div><p>Save what you know. Missing information stays unknown.</p><form id="ap-form" novalidate>
${input("description", "What do you intend to do? (required)", 500)}${input("purpose", "What would you like this to help with? (optional)")}
<div class="ap-grid">${select("source", "Where did this come from?", [
    ["not_recorded", "Not yet recorded"],
    ["self", "Chosen by me"],
    ["health_team", "Discussed with my health team"],
    ["other", "Another source"],
  ])}${select("progress", "Your progress", [
    ["exploring", "Exploring"],
    ["planned", "Planned"],
    ["underway", "Underway"],
    ["paused", "Paused"],
    ["completed", "Completed"],
    ["stopped", "Stopped"],
  ])}</div>
${input("source_detail", "Source detail (optional)")}
${select("discussion", "Discussion with your health team", [
  ["not_recorded", "Not recorded"],
  ["not_discussed", "Not discussed"],
  ["awaiting", "Awaiting discussion"],
  ["discussed", "Discussed"],
])}
<div id="ap-discussion-fields" hidden>${select(
    "outcome",
    "What was the outcome?",
    [
      ["not_recorded", "Outcome not recorded"],
      ["agreement", "Agreement"],
      ["modification", "Modification"],
      ["no_agreement", "No agreement"],
    ],
  )}<div class="ap-grid">${input("who", "Who was involved? (optional)", 200)}${input("when", "When? (optional; approximate is fine)", 100)}</div></div>
<div class="ap-grid">${select("review", "When would you like to review this?", [
    ["none", "No review point yet"],
    ["date", "On a date"],
    ["appointment", "At an appointment"],
    ["event", "When something happens"],
    ["decide", "When I decide"],
  ])}${select("effective", "When did this intention or change take effect?", [
    ["recorded", "When recorded"],
    ["date", "On a date"],
    ["unknown", "Not sure"],
  ])}</div>
<div id="ap-review-date-fields" hidden>${field("review_date", "Review date (YYYY-MM-DD; unfinished input can be saved)", `<input type="text" id="ap-review_date" name="review_date" maxlength="100" placeholder="YYYY-MM-DD">`)}</div>
<div id="ap-review-detail-fields" hidden>${input("review_detail", "Review arrangement (optional for an appointment)")}</div>
<div id="ap-effective-date-fields" hidden>${field("effective_date", "Effective date", `<input type="date" id="ap-effective_date" name="effective_date">`)}</div>
<p class="note">Progress and agreement are separate. Completed means you chose to finish this action; it does not confirm a health benefit.</p><div class="ap-save"><button class="btn pr" id="ap-save" type="submit">Save action</button><button class="btn" id="ap-retry" type="button" hidden>Retry the same save</button><span id="ap-status" role="status" aria-live="polite">Not saved yet</span></div><p id="ap-error" role="alert"></p></form>
<section id="ap-conflict" class="card" hidden tabindex="-1"><h3>Another version was saved</h3><p>Your edits remain in the editor. Review the saved version below before deciding how to continue.</p><pre id="ap-conflict-saved"></pre><button class="btn" id="ap-use-saved">Use saved version</button><button class="btn" id="ap-rebase">Keep editing my text against this version</button><p class="note">Neither button silently overwrites the saved version. Saving again is a new revision.</p></section>
<details class="ap-space"><summary>Revision history</summary><div id="ap-history">Save an action to start its history.</div></details></section>
<section role="tabpanel" id="panel-carry" aria-labelledby="tab-carry" hidden><h2>Choose what to take with you</h2><p>Print or download a snapshot of a saved version. Description, progress, source attribution and discussion status stay together so an intention cannot look like a verified instruction.</p><fieldset><legend>Optional information to include</legend>${[
    ["purpose", "Purpose"],
    ["source_detail", "Source detail"],
    ["discussion_detail", "Discussion detail"],
    ["review", "Review arrangement"],
    ["effective", "Effective date"],
  ]
    .map(
      ([id, label]) =>
        `<label class="ap-choice"><input type="checkbox" name="output" value="${id}" checked> ${label}</label>`,
    )
    .join(
      "",
    )}</fieldset><p id="ap-output-status" role="status">Save or open an action first.</p><div class="acts"><button class="btn pr" id="ap-preview-output">Preview selected information</button><button class="btn" id="ap-print" disabled>Print / save PDF</button><button class="btn" id="ap-download" disabled>Download selected JSON</button></div><div id="ap-output" class="ap-snapshot" hidden></div><p class="note">This pilot offers browser printing and JSON download. It does not issue a durable output receipt or send information to anyone.</p></section>
<p class="note ap-space">Educational organisation tool. It does not diagnose, prescribe or verify professional agreement. Learn, Explore and Evidence content will follow content review; they are not extra completion requirements.</p>${returns(
    [
      [`/w/${purchase.purchase_id}`, "My Prevent"],
      ["/products", "My Products"],
      ["/", "My Navigator"],
    ],
  )}</div><section id="ap-print-document" aria-hidden="true"></section>`;
}
