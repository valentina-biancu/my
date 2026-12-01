import test from 'node:test';
import assert from 'node:assert/strict';
import {createIntegrationProduct,integrationRoute,integrationDestination} from '../src/product.mjs';
const identity = {customer_id:'account-a'};
const url = new URL('https://my.example/integration/workspace-a');
const grant = () => ({workspaceId:'workspace-a',purchaseId:'purchase-a',product:'prevent',access:'active',canRead:true,
  recordTarget:{case_id:'case-a',record_id:'record-a',version_id:'version-a'}});
function setup(overrides={}) {
 const calls=[];
 const render=createIntegrationProduct({authorize:async()=>grant(),readRecord:async input=>{calls.push(input);return {text:'synthetic saved content'};},...overrides});
 return {calls,run:(input={})=>render({url,identity,...input})};
}
test('requires server adapters; does not silently select fixtures',()=>{
 assert.throws(()=>createIntegrationProduct({}),/adapters_required/);
});
test('route round trip preserves workspace and rejects extra destinations',()=>{
 assert.equal(integrationRoute(integrationDestination(url)),url.pathname);
 for(const path of ['/integration/a?record=other','/integration/a/b','/integration/%61','/integration/a#other']) assert.equal(integrationDestination(new URL(path,url)),null);
 assert.throws(()=>integrationRoute({page:'integration',workspace_id:'//evil'}));
});
test('requires authenticated identity before calling providers',async()=>{
 const s=setup({authorize:()=>{throw Error('must not run');}});
 assert.equal((await s.run({identity:null})).status,401);assert.equal(s.calls.length,0);
});
test('denied context does not read or disclose record',async()=>{
 const s=setup({authorize:async()=>null});const r=await s.run();
 assert.equal(r.status,404);assert.equal(s.calls.length,0);assert.doesNotMatch(await r.text(),/record-a|purchase-a/);
});
test('uses server-resolved target and no browser cookies in read adapter',async()=>{
 const s=setup();const r=await s.run();assert.equal(r.status,200);
 assert.deepEqual(s.calls[0],{identity,workspaceId:'workspace-a',purchaseId:'purchase-a',product:'prevent',target:grant().recordTarget});
 assert.equal(r.headers.get('Cache-Control'),'no-store');assert.match(await r.text(),/synthetic saved content/);
});
test('ended paid access can retain separately authorised read',async()=>{
 const s=setup({authorize:async()=>({...grant(),access:'ended'})});const r=await s.run();
 assert.equal(r.status,200);assert.equal(s.calls.length,1);assert.match(await r.text(),/Ended/);
});
test('read denial never invokes Records even with active paid access',async()=>{
 const s=setup({authorize:async()=>({...grant(),canRead:false})});const r=await s.run();
 assert.equal(r.status,200);assert.equal(s.calls.length,0);assert.match(await r.text(),/Records access is unavailable/);
});
test('wrong purchase context shape or workspace fails closed',async()=>{
 for(const change of [{workspaceId:'other'},{product:'clarify'},{canRead:'true'},{access:'pending'},{recordTarget:{record_id:'unbound'}}]) {
  const s=setup({authorize:async()=>({...grant(),...change})});assert.equal((await s.run()).status,503);assert.equal(s.calls.length,0);
 }
});
test('authority change during read suppresses content',async()=>{
 let count=0;const s=setup({authorize:async()=>++count===1?grant():null});const r=await s.run();
 assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/synthetic saved content/);
});
test('provider errors disclose neither secrets nor record content',async()=>{
 const s=setup({readRecord:async()=>{throw Error('secret-record-payload');}});const r=await s.run();
 assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/secret-record-payload/);
});
test('untrusted record text is escaped and save is explicitly unavailable',async()=>{
 const s=setup({readRecord:async()=>({text:'<script>alert(1)</script>'})});const r=await s.run();const body=await r.text();
 assert.match(body,/&lt;script&gt;/);assert.doesNotMatch(body,/<script>/);assert.match(body,/<button disabled>Save unavailable/);
 assert.match(r.headers.get('Content-Security-Policy'),/default-src 'none'/);
});
test('no-record context is distinct from a service failure',async()=>{
 const s=setup({authorize:async()=>({...grant(),recordTarget:null})});const r=await s.run();
 assert.equal(r.status,200);assert.equal(s.calls.length,0);assert.match(await r.text(),/No synthetic record has been assigned/);
});
