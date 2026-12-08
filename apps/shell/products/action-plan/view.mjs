import { esc, dates, returns } from "../../ui/navigator.mjs";
const options = (items) =>
  items.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
const field = (name, label, body) =>
  `<label class="ap-field" for="ap-${name}"><span>${label}</span>${body}</label>`;
const input = (name, label, max = 2000, hint = "") =>
  field(
    name,
    label,
    `<textarea id="ap-${name}" name="${name}" maxlength="${max}" rows="${max === 500 ? 3 : 2}"${hint ? ` aria-describedby="ap-${name}-hint"` : ""}></textarea>${hint ? `<small id="ap-${name}-hint">${esc(hint)}</small>` : ""}`,
  );
const select = (name, label, items) =>
  field(
    name,
    label,
    `<select id="ap-${name}" name="${name}">${options(items)}</select>`,
  );
export function actionPlanBody(purchase) {
  return `<div class="ap" data-workspace="${esc(purchase.purchase_id)}"><p class="ap-preview">Local integration pilot · Synthetic information only · Not connected to your account</p><header class="ap-hero"><p class="ap-kicker">Prevent · Action Plan</p><h1 tabindex="-1">Prevent Action Plan</h1><p>Record what you intend to do, why it matters to you, and when you want to look again. You can start with one sentence.</p><div class="ap-meta"><div><b>Purpose</b><span>Your working plan</span></div><div><b>You leave with</b><span>A plan and a printout</span></div><div><b>Saves to Records</b><span>Action and revision history</span></div><div><b>Content status</b><span>Pilot wording · not clinical guidance</span></div></div></header><details class="ap-context"><summary>${esc(purchase.name)} · purchase context</summary>${dates(purchase)}</details>
<nav class="ap-tabs" aria-label="Action Plan" role="tablist">${[
    ["start", "Start"],
    ["do", "My plan"],
    ["carry", "Print"],
  ]
    .map(
      ([id, label], i) =>
        `<button role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${id}">${label}</button>`,
    )
    .join("")}</nav>
<section role="tabpanel" id="panel-start" aria-labelledby="tab-start"><h2>Where would you like to start?</h2><p>Every choice opens the same editor. Only a description is needed to save.</p><div class="ap-grid ap-entry"><button class="card ap-start-choice" data-open-do="discussed">Record something discussed at an appointment</button><button class="card ap-start-choice" data-open-do="chosen">Add something I have chosen</button><button class="card ap-start-choice" data-open-do="explore">Explore a possibility</button><button class="card ap-start-choice" data-open-do="look">Look around first</button></div><p class="note ap-space">You do not need a completed medical history or an agreed plan to begin. Each purchase keeps its own working information.</p></section>
<section role="tabpanel" id="panel-do" aria-labelledby="tab-do" hidden><div id="ap-plan-list"><div class="ap-section-head"><h2>My plan</h2><button class="btn pr" id="ap-new">Add an action</button></div><p>These groups help you find your actions. They do not rank medical importance.</p><div id="ap-list" aria-live="polite">Loading saved actions…</div></div><div id="ap-editor" hidden><div class="ap-section-head"><h2 id="ap-editor-title">Record an action</h2><button class="btn" id="ap-plan-back">Back to my plan</button></div><p>Save what you know. Missing information stays unknown.</p><form id="ap-form" novalidate>
${input("description", "Action title — what will you do? (required)", 500, "For example: Walk for 20 minutes after dinner; or Discuss muscle aches with my health team.")}${input("purpose", "Why this matters to me (optional)", 2000, "What do you hope this action will help with? For example: Improve my stamina without feeling rushed.")}
<div class="ap-grid">${select(
    "source",
    "Where did the idea for this action come from?",
    [
      ["not_recorded", "Not yet recorded"],
      ["self", "Chosen by me"],
      ["health_team", "Discussed with my health team"],
      ["other", "Another source"],
    ],
  )}${select("progress", "Where am I with this action?", [
    ["exploring", "Exploring"],
    ["planned", "Planned"],
    ["underway", "Underway"],
    ["paused", "Paused"],
    ["completed", "Completed"],
    ["stopped", "Stopped"],
  ])}</div>
${input("source_detail", "More about where the idea came from (optional)", 2000, "For example: My own idea; something mentioned at an appointment; or a resource I read. This does not imply health-team agreement.")}
${select("discussion", "Have I discussed this action with my health team?", [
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
<div class="ap-grid">${select(
    "review",
    "When will I look back at how this is going?",
    [
      ["none", "No review point yet"],
      ["date", "On a date"],
      ["appointment", "At an appointment"],
      ["event", "When something happens"],
      ["decide", "When I decide"],
    ],
  )}${select("effective", "When did I decide on this action or change?", [
    ["recorded", "When recorded"],
    ["date", "On a date"],
    ["unknown", "Not sure"],
  ])}</div>
<div id="ap-review-date-fields" hidden>${field("review_date", "Review date (YYYY-MM-DD; unfinished input can be saved)", `<input type="text" id="ap-review_date" name="review_date" maxlength="100" placeholder="YYYY-MM-DD">`)}</div>
<div id="ap-review-detail-fields" hidden>${input("review_detail", "What will prompt my review? (optional for an appointment)")}</div>
<div id="ap-effective-date-fields" hidden>${field("effective_date", "Effective date", `<input type="date" id="ap-effective_date" name="effective_date">`)}</div>
<p class="note">The review point is when you look back at progress, not the date you intend to start or complete the action.</p><p class="note">Progress and agreement are separate. Completed means you chose to finish this action; it does not confirm a health benefit.</p><div class="ap-save"><button class="btn pr" id="ap-save" type="submit">Save action</button><button class="btn" id="ap-retry" type="button" hidden>Retry the same save</button><span id="ap-status" role="status" aria-live="polite">Not saved yet</span></div><p id="ap-error" role="alert"></p></form>
<section id="ap-conflict" class="card" hidden tabindex="-1"><h3>Another version was saved</h3><p>Your edits remain in the editor. Review the saved version below before deciding how to continue.</p><pre id="ap-conflict-saved"></pre><button class="btn" id="ap-use-saved">Use saved version</button><button class="btn" id="ap-rebase">Keep editing my text against this version</button><p class="note">Neither button silently overwrites the saved version. Saving again is a new revision.</p></section>
<details class="ap-space"><summary>Revision history</summary><div id="ap-history">Save an action to start its history.</div></details></div></section>
<section role="tabpanel" id="panel-carry" aria-labelledby="tab-carry" hidden><h2>Print or save your selected plan</h2><p>Choose a starting purpose, then select the saved actions and details you want to include.</p><div class="acts"><button class="btn" data-purpose="health_team_discussion">For my appointment</button><button class="btn" data-purpose="personal_review">A copy for myself</button><button class="btn" data-purpose="family_conversation">For someone supporting me</button></div><p class="note">A purpose pre-fills choices; you can change them. Identity and private notes are not included in this pilot.</p><fieldset><legend>Actions to include</legend><div id="ap-output-actions"></div></fieldset><p>Print or download a snapshot of a saved version. Description, progress, source attribution and discussion status stay together so an intention cannot look like a verified instruction.</p><fieldset><legend>Optional information to include</legend>${[
    ["purpose", "Why this matters to me"],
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
    )}</fieldset><p id="ap-output-status" role="status">Select saved actions, preview, then confirm the exact snapshot.</p><div class="acts"><button class="btn pr" id="ap-preview-output">Preview selected information</button><button class="btn" id="ap-print" disabled>Confirm and print / save PDF</button><button class="btn" id="ap-download" disabled>Confirm and download HTML</button></div><div id="ap-output" class="ap-snapshot" hidden></div><p class="note">Uses the existing Records selection, confirmation and delivery framework. Output receipts are local and last only while this server runs; saved actions persist. Browser Save as PDF is available; server-generated PDF and controlled sharing are not enabled. Once you give someone a copy, this service cannot retrieve it.</p></section>
<p class="note ap-space">Educational organisation tool. It does not diagnose, prescribe or verify professional agreement. Learn, Explore and Evidence content will follow content review; they are not extra completion requirements.</p>${returns(
    [
      [`/w/${purchase.purchase_id}`, "My Prevent"],
      ["/products", "My Products"],
      ["/", "My Navigator"],
    ],
  )}</div><section id="ap-print-document" aria-hidden="true"></section>`;
}
