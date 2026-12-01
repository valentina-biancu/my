import test from 'node:test';
import assert from 'node:assert/strict';
import {createShellHttpHost} from '../../apps/shell/server/auth-http.mjs';
import {createIntegrationProduct,integrationRoute,integrationDestination} from '../../apps/integration/src/product.mjs';

// Real Shell HTTP coordinator and product renderer, injected synthetic authorities.
// This does not claim a live Access/Records connection or a complete email journey.
async function fixture({wrongAccount=false,revokeDuringRead=false}={}) {
  const now=Date.now(),state={checks:0,reads:0,revoked:false};
  const access={
    async begin(){throw Error('not_expected');},async redeem(){throw Error('not_expected');},
    async revoke(){state.revoked=true;return {contract_version:1,revoked:true};},
    async check(){
      state.checks++;
      if(state.revoked)throw Error('revoked');
      return {contract_version:1,identity:{customer_id:wrongAccount?'another-account':'account',
        root_session_id:'root',shell_session_id:'shell',auth_generation:1,
        authenticated_at:now,assurance:'magic_link',expires_at:now+60000}};
    }
  };
  const render=createIntegrationProduct({
    async authorize({identity,workspaceId}){
      if(identity.customer_id!=='account'||workspaceId!=='workspace-a')return null;
      return {workspaceId,purchaseId:'purchase-a',product:'prevent',access:'active',canRead:true,
        recordTarget:{case_id:'case-a',record_id:'record-a',version_id:'version-a'}};
    },
    async readRecord(args){
      state.reads++;
      assert.equal(args.identity.customer_id,'account');
      assert.equal(args.purchaseId,'purchase-a');
      assert.deepEqual(args.target,{case_id:'case-a',record_id:'record-a',version_id:'version-a'});
      assert.equal('cookieHeader' in args,false);
      if(revokeDuringRead)state.revoked=true;
      return {text:'synthetic protected content'};
    }
  });
  const handle=createShellHttpHost({allowAuthRequest:async()=>true,
    clientOptions:{access,origin:'https://my.test',accessOrigin:'https://access.test',environment:'staging',
      keyId:'fixture',key:await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']),
      cookieMode:'session',transactionMs:600000,destinations:['home','integration']},
    csrfKey:await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign']),
    routeFor:d=>d.page==='home'&&d.workspace_id===null?'/':integrationRoute(d),
    destinationFor:integrationDestination,renderAccount:render});
  return {state,request:(path='/integration/workspace-a',signedIn=true)=>handle(new Request('https://my.test'+path,
    {headers:signedIn?{Cookie:'__Host-shyntesy_shell='+'a'.repeat(43)}:{}}))};
}

test('joined host preserves exact workspace on signed-out entry without reading',async()=>{
  const f=await fixture(),r=await f.request(undefined,false);
  assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/auth/start?page=integration&workspace=workspace-a');
  assert.equal(f.state.reads,0);assert.equal(f.state.checks,0);
});
test('joined host authenticates before read and rechecks before release',async()=>{
  const f=await fixture(),r=await f.request();assert.equal(r.status,200);
  assert.match(await r.text(),/synthetic protected content/);assert.equal(f.state.checks,2);assert.equal(f.state.reads,1);
  assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('another authenticated account cannot read this workspace',async()=>{
  const f=await fixture({wrongAccount:true}),r=await f.request();assert.equal(r.status,404);
  assert.doesNotMatch(await r.text(),/synthetic protected content/);assert.equal(f.state.reads,0);
});
test('unknown workspace cannot silently substitute the available purchase',async()=>{
  const f=await fixture(),r=await f.request('/integration/workspace-b');assert.equal(r.status,404);assert.equal(f.state.reads,0);
});
test('session revoked during read suppresses prepared record response',async()=>{
  const f=await fixture({revokeDuringRead:true}),r=await f.request();assert.equal(r.status,403);
  assert.doesNotMatch(await r.text(),/synthetic protected content/);assert.equal(f.state.reads,1);assert.equal(f.state.checks,2);
});
