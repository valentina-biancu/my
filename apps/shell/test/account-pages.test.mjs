import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePurchases,renderAccount,routeFor,destinationFor,publicPage} from '../server/account-pages.mjs';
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

test('partial Bundle availability is preserved in each card and matrix',async()=>{
 const bundle={...p,purchase_id:'bundle-1',offer_code:'navigator_bundle',name:'Heart Risk Navigator Bundle',products:[{code:'clarify',can_open:true},{code:'navigate',can_open:false},{code:'prevent',can_open:true}]};
 const body=await (await render('/w/bundle-1',[bundle])).text();
 const navigate=body.split('id="area-navigate"')[1].split('</section>')[0];
 assert.match(navigate,/Paid access to this area is unavailable/);assert.doesNotMatch(navigate,/My working context/);
 assert.match(body,/id="area-clarify"/);assert.match(body,/id="area-prevent"/);assert.match(body,/30-Day Heart Risk Action Programme/);
 const home=await (await render('/',[bundle,p])).text();assert.match(home,/bundle-layout/);assert.match(home,/bundle-minis/);assert.doesNotMatch(home,/href="\/w\/bundle-1#area-navigate"/);
});
test('null dates and payment states are displayed without inferred expiry or invented permissions',async()=>{
 for(const state of ['pending','failed','refunded','partially_refunded','disputed']){
  const body=await (await render('/products',[{...p,payment_status:state,access_from:null,access_until:null,products:[]}])).text();
  assert.match(body,/Access until Not available/);assert.doesNotMatch(body,/Invalid Date|This purchase has ended|Paid access available/);
 }
});
test('public v4.6 surface offers customer sign-in without personal-account or fixture controls',async()=>{
 const {publicPage}=await import('../server/account-pages.mjs');const body=await publicPage(new URL('https://my.test/')).text();
 assert.match(body,/class="hero"/);assert.match(body,/class="sb"/);assert.match(body,/Customer sign-in/);
 assert.doesNotMatch(body,/Alchemist|Preview account|id="acct"|free account|href="\/records"|session-guard|synthetic/i);
});
test('unavailable purchases remain visible but are excluded from primary open navigation',async()=>{
 const ended={...p,purchase_id:'old-purchase',products:[{code:'prevent',can_open:false}]};
 const body=await (await render('/products',[p,ended])).text();const nav=body.split('aria-label="Primary">')[1].split('</nav>')[0];
 assert.doesNotMatch(nav,/old-purchase/);assert.match(body,/href="\/w\/old-purchase"/);assert.match(body,/Previous and unavailable purchases/);
});

test('public customer sign-in is in the top navigation',async()=>{
 const body=await publicPage(new URL('https://my.example/')).text();
 const header=body.match(/<header class="top public-top">([\s\S]*?)<\/header>/)[1];
 assert.match(header,/href="\/auth\/sign-in"/);
});
test('Home shows four purchase cards and the drawer lists all active purchases with total',async()=>{
 const items=Array.from({length:5},(_,i)=>({...p,purchase_id:'purchase-'+(i+1),name:'Example '+(i+1)}));
 const body=await (await render('/',items)).text();
 const section=body.split('<section id="my-products" class="home-products">')[1].split('</section>')[0];
 assert.equal((section.match(/<article /g)||[]).length,4);
 const nav=body.match(/<nav class="nav"[\s\S]*?<\/nav>/)[0];
 for(const row of items)assert.ok(nav.includes('/w/'+row.purchase_id));
 assert.match(nav,/My Products \(5\)/);
});

test('furthest access end leads Home, products and drawer even when another purchase is newer',async()=>{
 const items=[{...p,purchase_id:'new-single',access_from:'2026-12-06T10:00:00.000Z',access_until:'2027-03-06T10:00:00.000Z'}, {...p,purchase_id:'earlier-bundle',offer_code:'navigator_bundle',name:'Bundle',access_until:'2027-07-29T10:00:00.000Z',products:['clarify','navigate','prevent'].map(code=>({code,can_open:true}))}, {...p,purchase_id:'ending-soon',access_until:'2026-12-10T10:00:00.000Z'}];
 for(const path of ['/','/products']){const body=await (await render(path,items)).text();const nav=body.match(/<nav class="nav"[\s\S]*?<\/nav>/)[0];const main=body.split('id="my-products"')[1];for(const part of [nav,main]){assert.ok(part.indexOf('/w/earlier-bundle')<part.indexOf('/w/new-single'));assert.ok(part.indexOf('/w/new-single')<part.indexOf('/w/ending-soon'));}}
});
