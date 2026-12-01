import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePurchases,renderAccount,routeFor,destinationFor} from '../server/account-pages.mjs';
const p={purchase_id:'purchase-1',offer_code:'prevent',name:'Prevent heart risk',payment_status:'paid',access_from:'2026-11-01T10:00:00.000Z',access_until:'2027-01-30T10:00:00.000Z',products:[{code:'prevent',can_open:true}]};
const render=(path,items=[p])=>renderAccount({url:new URL(path,'https://my.test'),loadPurchases:async()=>items});
test('server fields drive access, not browser date calculations',async()=>{
 const body=await (await render('/w/purchase-1')).text();assert.match(body,/Access confirms/);
 const denied=await (await render('/w/purchase-1',[{...p,products:[{code:'prevent',can_open:false}]}])).text();assert.match(denied,/Paid access to this area is unavailable/);
});
test('purchase-bound routes never substitute another purchase',async()=>{const r=await render('/w/other');assert.equal(r.status,404);assert.doesNotMatch(await r.text(),/2027/);});
test('empty list and provider failure have distinct outcomes',async()=>{
 assert.match(await (await render('/')).text(),/Prevent heart risk/);assert.match(await (await render('/',[])).text(),/No purchases/);
 const r=await renderAccount({url:new URL('https://my.test/'),loadPurchases:async()=>{throw Error('private details')}});assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/private details|No purchases are linked/);
});
test('malformed, duplicate and cross-product authority fields are rejected',()=>{
 for(const items of [[p,p],[{...p,products:[{code:'clarify',can_open:true}]}],[{...p,payment_status:'pending'}],[{...p,access_until:'tomorrow'}],[{...p,purchase_id:12}]])assert.throws(()=>validatePurchases(items));
});
test('server text is escaped and logout uses the real host route',async()=>{
 const body=await (await render('/',[{...p,name:'<script>bad()</script>'}])).text();assert.match(body,/&lt;script&gt;/);assert.doesNotMatch(body,/<script>bad/);assert.match(body,/href="\/auth\/logout"/);
});
test('registered destinations round trip without queries or arbitrary redirects',()=>{
 for(const path of ['/','/products','/records','/help','/w/purchase-1'])assert.equal(routeFor(destinationFor(new URL(path,'https://my.test'))),path);
 for(const path of ['/w/a?purchase=b','/w/a/tool','/#home'])assert.equal(destinationFor(new URL(path,'https://my.test')),null);
});
