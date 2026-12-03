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

for(const prior of ['live','expired','deleted']){
test('same-customer welcome with prior '+prior+' Shell session',async t=>{
 const {c,browser}=await setup(t),b=browser();
 b.jars[accessOrigin].set('__Host-shyntesy_access',c.rootSession.raw);
 await b.handshake('/auth/start?page=home');
 assert.ok(b.jars[origin].has('__Host-shyntesy_shell'));
 if(prior==='expired')await c.db.prepare('UPDATE shell_auth SET idle_expires_at=1 WHERE session_hash IS NOT NULL').run();
 if(prior==='deleted')await c.db.prepare('DELETE FROM shell_auth WHERE session_hash IS NOT NULL').run();
 const email=(await c.db.prepare('SELECT email_original FROM customers WHERE id=(SELECT customer_id FROM access_sessions LIMIT 1)').first()).email_original;
 const created=await (await c.request('/__local/purchases',{method:'POST',body:JSON.stringify({email})})).json();
 await b.visit(created.local_magic_url);
 const redeem=await b.visit(accessOrigin+'/api/magic/redeem',{method:'POST',headers:{Origin:accessOrigin}});
 const result=await b.handshake(redeem.headers.get('Location'));
 assert.equal(result.response.status,200);
});
}

test('fresh email for a different customer does not replace a live Shell account',async t=>{
 const {c,browser}=await setup(t),b=browser();
 b.jars[accessOrigin].set('__Host-shyntesy_access',c.rootSession.raw);
 await b.handshake('/auth/start?page=home');
 const previous=b.jars[origin].get('__Host-shyntesy_shell');
 const created=await (await c.request('/__local/purchases',{method:'POST',body:JSON.stringify({email:'different-customer@example.invalid'})})).json();
 await b.visit(created.local_magic_url);
 const redeem=await b.visit(accessOrigin+'/api/magic/redeem',{method:'POST',headers:{Origin:accessOrigin}});
 const result=await b.handshake(redeem.headers.get('Location'));
 assert.equal(result.response.status,403);assert.equal(b.jars[origin].get('__Host-shyntesy_shell'),previous);
});
