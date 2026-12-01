// Server-side product screen. The host supplies live authority and Records adapters.
// This module does not issue credentials, calculate entitlement or persist records.
const REF = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const exact = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).sort().join('|') === [...keys].sort().join('|');

export function integrationDestination(url) {
  if (url.search || url.hash) return null;
  const match = /^\/integration\/([A-Za-z0-9][A-Za-z0-9._:-]{0,199})$/.exec(url.pathname);
  return match ? {page:'integration', workspace_id:match[1]} : null;
}

export function integrationRoute(destination) {
  if (!exact(destination, ['page','workspace_id']) || destination.page !== 'integration'
    || typeof destination.workspace_id !== 'string' || !REF.test(destination.workspace_id)) throw Error('invalid_destination');
  return `/integration/${destination.workspace_id}`;
}

function page(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · My Navigator</title></head><body><main tabindex="-1"><p>System integration · synthetic data only</p><h1>${esc(title)}</h1>${body}<nav aria-label="Return and account"><p><a href="/">Back to My Navigator</a> · <a href="/auth/logout">Sign out</a></p></nav></main></body></html>`, {
    status, headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"}
  });
}
function context(value, workspaceId) {
  if (!exact(value,['workspaceId','purchaseId','product','access','canRead','recordTarget'])
    || value.workspaceId !== workspaceId || typeof value.purchaseId !== 'string' || !REF.test(value.purchaseId)
    || value.product !== 'prevent' || !['active','ended'].includes(value.access)
    || typeof value.canRead !== 'boolean') throw Error('invalid_context');
  const target = value.recordTarget;
  if (target !== null && (!exact(target,['case_id','record_id','version_id'])
    || Object.values(target).some(v => typeof v !== 'string' || !REF.test(v)))) throw Error('invalid_target');
  // Copy approved primitive fields. Do not retain a provider-owned mutable object.
  return {workspaceId:value.workspaceId,purchaseId:value.purchaseId,product:value.product,
    access:value.access,canRead:value.canRead,recordTarget:target === null ? null : {
      case_id:target.case_id,record_id:target.record_id,version_id:target.version_id}};
}

/** Host-only composition seam, not an Access/Records wire contract.
 * authorize must verify the live account and exact workspace/purchase, returning
 * null for denied/unknown contexts. readRecord must use a real operation-bound
 * delegation and Records permission checks. Neither may trust URL ownership.
 * The surrounding Shell host must authenticate before invocation and recheck
 * the account before releasing the Response. No browser cookies are passed here.
 */
export function createIntegrationProduct({authorize, readRecord}) {
  if (typeof authorize !== 'function' || typeof readRecord !== 'function') throw Error('integration_adapters_required');
  return async function render({url, identity}) {
    const destination = integrationDestination(url);
    if (!destination) return page('Page unavailable','<p>This destination is unavailable.</p>',404);
    if (!identity || typeof identity.customer_id !== 'string' || !REF.test(identity.customer_id)) {
      return page('Sign-in required','<p>Open this page through My Navigator.</p>',401);
    }
    const workspaceId = destination.workspace_id;
    try {
      const current = await authorize({identity, workspaceId});
      if (current === null) return page('Page unavailable','<p>This destination is unavailable.</p>',404);
      const approved = context(current, workspaceId);
      let recordText = '<p>No synthetic record has been assigned to this test destination.</p>';
      if (!approved.canRead) recordText = '<p>Records access is unavailable.</p>';
      else if (approved.recordTarget !== null) {
        // Server-resolved target only: never accept a browser-supplied record ID.
        const record = await readRecord({identity, workspaceId, purchaseId:approved.purchaseId,
          product:'prevent', target:{...approved.recordTarget}});
        if (!exact(record,['text']) || typeof record.text !== 'string' || record.text.length > 20000) throw Error('invalid_record');
        recordText = `<pre>${esc(record.text)}</pre>`;
      }
      // Revalidate after asynchronous record access, immediately before rendering.
      const latest = await authorize({identity, workspaceId});
      if (latest === null || JSON.stringify(context(latest, workspaceId)) !== JSON.stringify(approved)) throw Error('authority_changed');
      return page('Prevent integration', `<p>This screen tests the shared service connections. It is not the Prevent product.</p>
        <dl><dt>Purchase</dt><dd>${esc(approved.purchaseId)}</dd><dt>Workspace</dt><dd>${esc(workspaceId)}</dd><dt>Paid access</dt><dd>${approved.access === 'active' ? 'Active' : 'Ended'}</dd></dl>
        <section aria-labelledby="record"><h2 id="record">Authorised synthetic record</h2>${recordText}</section>
        <section aria-labelledby="save"><h2 id="save">Save and recover</h2><p>Not connected yet. This screen does not save or edit records.</p><button disabled>Save unavailable</button></section>`);
    } catch {
      // No raw provider errors, identity, record existence or content in failure output.
      return page('Service unavailable','<p>We could not load this page. Please try again later.</p>',503);
    }
  };
}
