import test from 'node:test';
import assert from 'node:assert/strict';
import {createShellHttpHost,shellAccessAdapter} from '../server/auth-http.mjs';
const token='a'.repeat(43),origin='https://my.test';
async function host(){
 const now=Date.now(),state={revokes:0,checks:0,unavailable:false,inactive:false,operations:[]};
 const access={async begin(){throw Error('not_expected')},async redeem(){throw Error('not_expected')},async check(input){state.operations.push(input.operation);state.checks++;if(state.inactive){const e=Error('shell_session_inactive');e.code='shell_session_inactive';throw e;}if(state.unavailable)throw Error('unavailable');return {contract_version:1,identity:{customer_id:'account',root_session_id:'root',shell_session_id:'shell',auth_generation:1,authenticated_at:now,assurance:'magic_link',expires_at:now+60000}};},async revoke(){state.revokes++;if(state.unavailable)throw Error('unavailable');return {contract_version:1,revoked:true}}};
 const routeFor=d=>{if(d.page==='home'&&d.workspace_id===null)return '/';if(d.page==='records'&&d.workspace_id===null)return '/records';throw Error('invalid_destination');};
 const handle=createShellHttpHost({allowAuthRequest:async()=>true,clientOptions:{access,origin,accessOrigin:'https://access.test',environment:'staging',keyId:'test-only',key:await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']),cookieMode:'session',transactionMs:600000,destinations:['home','records']},csrfKey:await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign']),routeFor,destinationFor:url=>url.pathname==='/records'?{page:'records',workspace_id:null}:url.pathname==='/'?{page:'home',workspace_id:null}:null,renderPublic:url=>url.pathname==='/'?new Response('<h1>My Navigator</h1><a href="/auth/sign-in">Customer sign-in</a>'):null,renderAccount:async()=>new Response('private fixture')});
 return {state,request:(path,init={})=>handle(new Request(origin+path,init))};
}

test('signed-out deep links preserve their destination and unknown paths do not start sign-in',async()=>{
 const c=await host();const r=await c.request('/records');assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/auth/sign-in?page=records');
 assert.equal((await c.request('/unknown')).status,404);assert.equal(c.state.checks,0);
 const welcome=await c.request('/');assert.match(await welcome.text(),/Customer sign-in/);assert.equal(welcome.headers.get('Cache-Control'),'no-store');
});

test('logout GET is a confirmation; POST requires session-bound CSRF and exact origin',async()=>{
 const c=await host(),Cookie='__Host-shyntesy_shell='+token;
 const r=await c.request('/auth/logout',{headers:{Cookie}}),body=await r.text(),csrf=body.match(/name="csrf" value="([^"]+)"/)[1];assert.equal(c.state.revokes,0);assert.equal(r.headers.get('Referrer-Policy'),'strict-origin');
 for(const [o,value] of [['https://access.test',csrf],['null',csrf],[origin,'wrong']])assert.equal((await c.request('/auth/logout',{method:'POST',headers:{Origin:o,Cookie},body:new URLSearchParams({csrf:value})})).status,403);
 assert.equal(c.state.revokes,0);
 const done=await c.request('/auth/logout',{method:'POST',headers:{Origin:origin,Cookie},body:new URLSearchParams({csrf})});assert.equal(done.status,303);assert.equal(done.headers.get('Referrer-Policy'),'no-referrer');assert.equal(c.state.revokes,1);assert.match(done.headers.get('Set-Cookie'),/Max-Age=0/);
});

test('unavailable authority does not render private content or report successful sign-out',async()=>{
 const c=await host();c.state.unavailable=true;
 const r=await c.request('/records',{headers:{Cookie:'__Host-shyntesy_shell='+token}});assert.equal(r.status,503);assert.equal(r.headers.get('Referrer-Policy'),'strict-origin');assert.doesNotMatch(await r.text(),/private fixture/);assert.equal(r.headers.has('Set-Cookie'),false);
});

test('private adapter requires an injected binding and cannot substitute a public fetch',async()=>{
 assert.throws(()=>shellAccessAdapter(null),/binding_required/);
 const seen=[];const adapter=shellAccessAdapter({async fetch(request){seen.push(request.url);return Response.json({code:'not_available'},{status:404});}});
 await assert.rejects(adapter.check({session_token:token,operation:'shell_view'}),/unavailable/);
 assert.deepEqual(seen,['https://shell-access.internal/internal/shell/check']);
});

test('customer sign-in delegates to existing Access recovery without creating a transaction',async()=>{
 const c=await host();const r=await c.request('/auth/sign-in?page=records');assert.equal(r.status,303);
 const u=new URL(r.headers.get('Location'));assert.equal(u.origin,'https://access.test');assert.equal(u.pathname,'/recover');
 assert.deepEqual(JSON.parse(u.searchParams.get('destination')),{page:'records',workspace_id:null});assert.equal(c.state.checks,0);
 for(const path of ['/auth/sign-in?page=home&page=records','/auth/sign-in?page=https://evil.invalid','/auth/sign-in?return=https://evil.invalid'])assert.equal((await c.request(path)).status,403);
});

test('private adapter only classifies the exact check inactivity response',async()=>{
 const {shellAccessAdapter}=await import('../server/auth-http.mjs');
 for(const [status,body,inactive] of [[403,{code:'shell_session_inactive'},true],[503,{code:'shell_session_inactive'},false],[403,{code:'shell_auth_denied'},false],[403,{code:'shell_session_inactive',extra:true},false]]){
  const adapter=shellAccessAdapter({fetch:async()=>new Response(JSON.stringify(body),{status})});
  await assert.rejects(adapter.check({}),e=>(e.code==='shell_session_inactive')===inactive);
  await assert.rejects(adapter.redeem({}),e=>e.code!=='shell_session_inactive');
 }
});

test('recovery clears local cookies and goes straight to the existing Access email form',async()=>{
 const c=await host();
 const page=await c.request('/records',{headers:{Cookie:'__Host-shyntesy_shell='+token}});
 const policy=page.headers.get('Content-Security-Policy');
 assert.match(policy, /(?:^|; )connect-src 'self'(?:;|$)/);
 assert.match(policy, /form-action 'self'/);
 assert.equal((await c.request('/auth/reset',{method:'POST',headers:{Origin:'https://other.invalid'}})).status,403);
 const reset=await c.request('/auth/reset',{method:'POST',headers:{Origin:origin}});
 assert.equal(reset.status,303);const target=new URL(reset.headers.get('Location'));assert.equal(target.origin,'https://access.test');assert.equal(target.pathname,'/recover');assert.deepEqual(JSON.parse(target.searchParams.get('destination')),{page:'home',workspace_id:null});
 assert.ok(reset.headers.getSetCookie().some(v=>v.startsWith('__Host-shyntesy_shell=;')&&v.includes('Max-Age=0')));
 const error=await c.request('/auth/callback');assert.match(error.headers.get('Content-Security-Policy'),/form-action 'self' https:\/\/access.test$/);assert.match(await error.text(),/Send me a sign-in link/);assert.match(reset.headers.get('Content-Security-Policy'),/form-action 'self' https:\/\/access.test$/);assert.ok(!policy.includes('https://access.test'));
});

 test('only same-origin or direct document navigation refreshes idle authority',async()=>{
 for(const [mode,dest,site,expected] of [['navigate','document','same-origin','shell_navigation'],['navigate','document','none','shell_navigation'],['cors','empty','same-origin','shell_view'],['navigate','document','cross-site','shell_view'],['navigate','document','same-site','shell_view'],['','','','shell_view']]){
  const c=await host();const r=await c.request('/',{headers:{Cookie:'__Host-shyntesy_shell='+token,'Sec-Fetch-Mode':mode,'Sec-Fetch-Dest':dest,'Sec-Fetch-Site':site}});
  assert.equal(r.status,200);assert.deepEqual(c.state.operations,[expected,'shell_view']);
 }
 });

 test('inactive sessions open public Home directly; protected destinations go to sign-in without substitution',async()=>{
 const c=await host();c.state.inactive=true;const headers={Cookie:'__Host-shyntesy_shell='+token};
 const home=await c.request('/',{headers});assert.equal(home.status,200);assert.equal(home.headers.has('Location'),false);assert.match(home.headers.get('Set-Cookie'),/Max-Age=0/);assert.match(await home.text(),/Customer sign-in/);
 const records=await c.request('/records',{headers});assert.equal(records.status,303);assert.equal(records.headers.get('Location'),'/auth/sign-in?page=records');assert.match(records.headers.get('Set-Cookie'),/Max-Age=0/);
 const form=await c.request(records.headers.get('Location'));const target=new URL(form.headers.get('Location'));assert.equal(target.pathname,'/recover');assert.equal(JSON.parse(target.searchParams.get('destination')).page,'records');
 });
 test('malformed local session clears only Shell session and never calls authority',async()=>{
 const c=await host();const r=await c.request('/',{headers:{Cookie:'__Host-shyntesy_shell=broken; unrelated=keep'}});assert.equal(r.status,200);assert.equal(c.state.checks,0);assert.equal(r.headers.getSetCookie().length,1);assert.match(r.headers.get('Set-Cookie'),/^__Host-shyntesy_shell=;/);
 });
 test('temporary authority failure retains cookie and offers retry at original destination',async()=>{
 const c=await host();c.state.unavailable=true;const r=await c.request('/records',{headers:{Cookie:'__Host-shyntesy_shell='+token}});assert.equal(r.status,503);assert.equal(r.headers.has('Set-Cookie'),false);const body=await r.text();assert.match(body,/href="\/records"/);assert.doesNotMatch(body,/Sign-in could not continue|private fixture/);
 });

test('inactive background check clears cookie and signals automatic navigation without exposing content',async()=>{const c=await host();c.state.inactive=true;const r=await c.request('/records',{headers:{Cookie:'__Host-shyntesy_shell='+token,'Sec-Fetch-Dest':'empty'}});assert.equal(r.status,401);assert.equal(r.headers.get('X-Shell-Session'),'inactive');assert.match(r.headers.get('Set-Cookie'),/Max-Age=0/);assert.equal(await r.text(),'');});
