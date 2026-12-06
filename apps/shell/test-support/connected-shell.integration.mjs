// Cross-repository HTTP journey test. Neither repository becomes a runtime dependency.
import test from 'node:test';
import assert from 'node:assert/strict';
import {isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
if(!process.env.HF_ACCESS_REPO||!isAbsolute(process.env.HF_ACCESS_REPO))throw Error('Set HF_ACCESS_REPO to the isolated Access repository folder');
const {harness,policy}=await import(pathToFileURL(join(process.env.HF_ACCESS_REPO,'tests/helpers/shell-auth-harness.mjs')));
const origin='https://my.test',accessOrigin='https://access.test';
const unescape=s=>s.replaceAll('&quot;','"').replaceAll('&amp;','&').replaceAll('&#039;',"'");
const field=(s,name)=>unescape(s.match(new RegExp('name="'+name+'" value="([^"]*)"'))?.[1]??'');
const require=createRequire(join(process.env.HF_ACCESS_REPO,'package.json'));
const wr=createRequire(require.resolve('wrangler/package.json'));
const {build}=wr('esbuild');
const bundle=await build({entryPoints:[fileURLToPath(new URL('../worker/index.mjs',import.meta.url))],bundle:true,write:false,format:'esm',platform:'neutral',loader:{'.css':'text','.txt':'text'}});
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
async function setup(t){
 const c=await harness(t,{enableHttp:true,destinations:['home','products','workspace_overview','records','help']}),binding=await c.mf.getWorker('shell-caller');
 const purchase=(await c.db.prepare('SELECT id FROM purchases LIMIT 1').first()).id;
 const control={outage:false,revokeAfterList:false,rateAllowed:true};
 const env={APP_ENV:'staging',
  SHELL_HOST_CONFIG:JSON.stringify({environment:'staging',origin,accessOrigin,keyId:'test-only',cookieMode:'session',transactionMs:policy.transactionMs,destinations:['home','products','workspace_overview','records','help']}),
  SHELL_COOKIE_KEY:'a1'.repeat(32),SHELL_CSRF_KEY:'b2'.repeat(32),
  SHELL_AUTH_LIMIT:{limit:async()=>({success:control.rateAllowed})},
  ACCESS:{fetch:async r=>{
   if(control.outage&&new URL(r.url).pathname.endsWith('/purchases'))return new Response('',{status:503});
   const response=await binding.fetch(r);
   if(control.revokeAfterList&&new URL(r.url).pathname.endsWith('/purchases'))await c.db.prepare('UPDATE access_sessions SET revoked_at=1').run();
   return response;
  }}
 };
 const handle=req=>worker.fetch(req,env);
 function browser(){
  const jars={[origin]:new Map(),[accessOrigin]:new Map()};
  const cookie=o=>[...jars[o]].map(([k,v])=>k+'='+v).join('; ');
  async function visit(url,init={}){
   const u=new URL(url,origin),headers=new Headers(init.headers);headers.set('Cookie',cookie(u.origin));headers.set('CF-Connecting-IP','192.0.2.1');
   const req=new Request(u,{...init,headers,redirect:'manual'});
   const r=u.origin===origin?await handle(req):await c.request(u.pathname+u.search,{...init,headers});
   assert.equal(r.headers.get('Cache-Control'),'no-store');
   for(const raw of r.headers.getSetCookie()){const pair=raw.split(';')[0],n=pair.indexOf('=');if(/Max-Age=0(?:;|$)/.test(raw))jars[u.origin].delete(pair.slice(0,n));else jars[u.origin].set(pair.slice(0,n),pair.slice(n+1));}
   return r;
  }
  async function handshake(start){
   let u=new URL(start,origin),r;
   for(let i=0;i<10;i++){
    r=await visit(u);
    if(r.status===303){u=new URL(r.headers.get('Location'),u);continue;}
    if(u.origin===accessOrigin&&u.pathname==='/shell/authorize'&&r.status===200){
     const form=await r.text();r=await visit(accessOrigin+'/shell/authorize',{method:'POST',headers:{Origin:accessOrigin},body:new URLSearchParams({transaction:field(form,'transaction'),state:field(form,'state'),csrf:field(form,'csrf')})});
     assert.equal(r.status,303);u=new URL(r.headers.get('Location'));continue;
    }
    return {url:u,response:r};
   }
   throw Error('redirect_loop');
  }
  return {jars,visit,handshake,cookie};
 }
 return {c,browser,purchase,control,env};
}

test('assembled Worker reuses Access handoff, displays actual account purchases, and revokes through logout',async t=>{
 const {c,browser,purchase}=await setup(t),b=browser();
 b.jars[accessOrigin].set('__Host-shyntesy_access',c.rootSession.raw);
 const result=await b.handshake('/auth/start?page=home');
 assert.equal(result.url.href,origin+'/');assert.match(await result.response.text(),new RegExp('/w/'+purchase));
 const purchased=await b.visit('/w/'+purchase);assert.equal(purchased.status,200);assert.match(await purchased.text(),/Access confirms/);
 assert.ok(b.jars[origin].get('__Host-shyntesy_shell'));assert.equal(b.jars[origin].has('__Host-shyntesy_access'),false);
 const oldSession=b.jars[origin].get('__Host-shyntesy_shell');
 const logout=await b.visit('/auth/logout'),csrf=field(await logout.text(),'csrf');
 const denied=await b.visit('/auth/logout',{method:'POST',headers:{Origin:accessOrigin},body:new URLSearchParams({csrf})});assert.equal(denied.status,403);
 const done=await b.visit('/auth/logout',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({csrf})});assert.equal(done.status,303);
 assert.equal(b.jars[origin].has('__Host-shyntesy_shell'),false);
 assert.equal((await c.db.prepare('SELECT revoked_at FROM access_sessions').first()).revoked_at!==null,true);
 assert.equal((await b.visit('/w/'+purchase)).status,303);
 b.jars[origin].set('__Host-shyntesy_shell',oldSession);
 const restored=await b.visit('/w/'+purchase);assert.equal(restored.status,303);assert.equal(restored.headers.get('Location'),'/auth/sign-in?page=workspace_overview&workspace='+purchase);assert.equal(b.jars[origin].has('__Host-shyntesy_shell'),false);assert.doesNotMatch(await restored.text(),/Access confirms/);
});

test('returning sign-in resubmits through Access; opening the email in another browser preserves the exact purchase destination using a fresh handshake',async t=>{
 const {c,browser,purchase}=await setup(t),first=browser();
 const start=await first.handshake('/w/'+purchase);
 assert.equal(start.url.pathname,'/recover');
 const destination=field(await start.response.text(),'destination');
 const email=(await c.db.prepare('SELECT email_original FROM customers').first()).email_original;
 await first.visit(accessOrigin+'/api/recovery',{method:'POST',headers:{Origin:accessOrigin},body:new URLSearchParams({email,destination})});
 assert.equal(c.emails.length,1);
 const link=c.emails[0].text.match(/https:\/\/access.test\/magic\?token=\S+/)[0];
 const second=browser();assert.equal((await second.visit(link)).status,200);
 const redeem=await second.visit(accessOrigin+'/api/magic/redeem',{method:'POST',headers:{Origin:accessOrigin}});
 assert.equal(redeem.status,303);
 const finish=await second.handshake(redeem.headers.get('Location'));
 assert.equal(finish.url.pathname,'/w/'+purchase);assert.equal(finish.url.search,'');
 assert.equal(first.jars[origin].has('__Host-shyntesy_shell'),false);
 assert.equal((await c.db.prepare('SELECT count(*) n FROM shell_auth WHERE consumed_at IS NOT NULL').first()).n,1);
});

test('customer-only recovery does not email an account without purchases or create an unknown account',async t=>{
 const {c,browser}=await setup(t),b=browser();
 await c.db.prepare("INSERT INTO customers(id,email_normalized,email_original,status,created_at,updated_at) VALUES ('no-purchase','visitor@example.invalid','visitor@example.invalid','active',unixepoch(),unixepoch())").run();
 for(const email of ['visitor@example.invalid','unknown@example.invalid']){
  const response=await b.visit(accessOrigin+'/api/recovery',{method:'POST',headers:{Origin:accessOrigin},body:new URLSearchParams({email})});
  assert.equal(response.status,200);assert.match(await response.text(),/If an account is available/);
 }
 assert.equal(c.emails.length,0);
 assert.equal((await c.db.prepare("SELECT count(*) n FROM customers WHERE email_original='unknown@example.invalid'").first()).n,0);
});

test('malformed callback and external destination cannot create a cookie or redirect outside the configured origins',async t=>{
 const {browser}=await setup(t),b=browser();
 for(const path of ['/auth/start?page=https%3A%2F%2Fevil.invalid','/auth/start?page=home&page=records','/auth/callback?code=x&state=y&transaction=z']){
  const r=await b.visit(path);assert.equal(r.status,403);assert.equal(r.headers.has('Location'),false);
 }
 assert.equal(b.jars[origin].has('__Host-shyntesy_shell'),false);
 assert.equal((await b.visit('/auth/reset',{method:'POST',headers:{Origin:'https://evil.invalid'}})).status,403);
});


test('purchase-service outage is not an empty account and revocation suppresses prepared content',async t=>{
 const {c,browser,control}=await setup(t),b=browser();b.jars[accessOrigin].set('__Host-shyntesy_access',c.rootSession.raw);
 await b.handshake('/auth/start?page=home');control.outage=true;
 const failed=await b.visit('/');assert.equal(failed.status,503);assert.match(await failed.text(),/Purchases unavailable/);
 control.outage=false;control.revokeAfterList=true;
 const revoked=await b.visit('/');assert.equal(revoked.status,200);assert.equal(b.jars[origin].has('__Host-shyntesy_shell'),false);assert.doesNotMatch(await revoked.text(),/View purchase/);
});
test('assembled Worker enforces rate limiter and fails closed on missing keys',async t=>{
 const {browser,control,env}=await setup(t),b=browser();control.rateAllowed=false;
 assert.equal((await b.visit('/auth/start')).status,429);
 control.rateAllowed=true;delete env.SHELL_COOKIE_KEY;
 assert.equal((await b.visit('/auth/start')).status,503);
});
test('static resources do not expose fixtures and restored-page guard forces server revalidation',async t=>{
 const {browser}=await setup(t),b=browser();
 const js=await b.visit('/session-guard.mjs');assert.equal(js.status,200);const text=await js.text();assert.match(text,/pagehide/);assert.match(text,/e.persisted/);assert.match(text,/location.reload/);
 assert.equal((await b.visit('/style.css')).status,200);
 assert.equal((await b.visit('/app.mjs')).status,404);
});


test('new purchase welcome magic confirmation reaches Shell and its own purchase card',async t=>{
 const {c,browser}=await setup(t),b=browser();
 const created=await (await c.request('/__local/purchases',{method:'POST',body:JSON.stringify({email:'welcome-connected@example.invalid'})})).json();
 await b.visit(created.local_magic_url);
 const redeem=await b.visit(accessOrigin+'/api/magic/redeem',{method:'POST',headers:{Origin:accessOrigin}});
 assert.equal(redeem.status,303);assert.equal(new URL(redeem.headers.get('Location')).origin,origin);
 const result=await b.handshake(redeem.headers.get('Location'));assert.equal(result.response.status,200);
 const owner=(await c.db.prepare("SELECT id FROM customers WHERE email_original='welcome-connected@example.invalid'").first()).id;
 const own=(await c.db.prepare('SELECT id FROM purchases WHERE customer_id=?1').bind(owner).first()).id;
 assert.match(await result.response.text(),new RegExp('/w/'+own));
});

test('background view checks carry stable digests only after live authority succeeds',async t=>{
 const {c,browser,control}=await setup(t),b=browser();
 b.jars[accessOrigin].set('__Host-shyntesy_access',c.rootSession.raw);
 await b.handshake('/auth/start?page=home');
 const first=await b.visit('/'),digest=first.headers.get('X-Shell-View');assert.match(digest,/^[a-f0-9]{64}$/);
 assert.ok((await first.text()).includes('name="shell-view" content="'+digest+'"'));
 assert.equal((await b.visit('/')).headers.get('X-Shell-View'),digest);
 control.revokeAfterList=true;
 const denied=await b.visit('/',{headers:{'Sec-Fetch-Dest':'empty'}});assert.equal(denied.status,401);assert.equal(denied.headers.get('X-Shell-View'),null);assert.equal(denied.headers.get('X-Shell-Session'),'inactive');assert.equal(b.jars[origin].has('__Host-shyntesy_shell'),false);
});

test('expired real Access session opens public Navigator and its single sign-in link reaches recovery',async t=>{
 const {c,browser}=await setup(t),b=browser();b.jars[accessOrigin].set('__Host-shyntesy_access',c.rootSession.raw);await b.handshake('/auth/start?page=home');
 await c.db.prepare('UPDATE access_sessions SET idle_expires_at=unixepoch()-1').run();
 const home=await b.visit('/');assert.equal(home.status,200);const body=await home.text();assert.match(body,/Customer sign-in/);assert.doesNotMatch(body,/Sign-in could not continue|View purchase/);assert.equal(b.jars[origin].has('__Host-shyntesy_shell'),false);
 const recovery=await b.handshake('/auth/sign-in');assert.equal(recovery.url.origin,accessOrigin);assert.equal(recovery.url.pathname,'/recover');assert.equal(recovery.response.status,200);
});
