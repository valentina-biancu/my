import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../ui/session-guard.js.txt',import.meta.url),'utf8');
function harness(fetch){
 const events={},timers=[],root={style:{visibility:'visible'}},state={reloads:0,replaced:false};
 const document={hidden:false,documentElement:root,querySelector:()=>({content:'same'}),addEventListener:(k,v)=>events[k]=v,createElement:()=>({append(){},focus(){}}),body:{replaceChildren(){state.replaced=true}}};
 vm.runInNewContext(source,{document,location:{pathname:'/w/example',search:'',reload(){state.reloads++}},fetch,AbortController,setTimeout:f=>(timers.push(f),timers.length),clearTimeout(){},setInterval:f=>events.tick=f,addEventListener:(k,v)=>events[k]=v});
 return {events,document,state,timers};
}
const reply=(digest='same',ok=true)=>({ok,headers:{get:()=>digest}});
test('unchanged authorised checks do not conceal or reload the visible page',async()=>{let options;const h=harness(async(p,o)=>(options=o,reply()));await h.events.tick();assert.equal(h.state.reloads,0);assert.equal(h.document.documentElement.style.visibility,'visible');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error')});
test('changed authorised view conceals before one reload',async()=>{const h=harness(async()=>reply('different'));await h.events.tick();await h.events.tick();assert.equal(h.state.reloads,1);assert.equal(h.document.documentElement.style.visibility,'hidden')});
test('denied or unmarked responses remove protected content without a reload loop',async()=>{for(const r of [reply('same',false),reply(null)]){const h=harness(async()=>r);await h.events.tick();await h.events.tick();assert.ok(h.state.replaced);assert.equal(h.state.reloads,0)}});
test('restored view is concealed until its fresh check succeeds',async()=>{let finish;const h=harness(()=>new Promise(r=>finish=r));h.events.pageshow({persisted:true});assert.equal(h.document.documentElement.style.visibility,'hidden');finish(reply());await new Promise(r=>setImmediate(r));assert.equal(h.document.documentElement.style.visibility,'visible')});
test('a stale response cannot reveal a hidden page',async()=>{let finish;const h=harness(()=>new Promise(r=>finish=r));const work=h.events.tick();h.document.hidden=true;h.events.visibilitychange();finish(reply());await work;assert.equal(h.document.documentElement.style.visibility,'hidden')});
test('timeout removes protected content and presents retry',async()=>{const h=harness((p,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))));const work=h.events.tick();h.timers[0]();await work;assert.ok(h.state.replaced);assert.equal(h.state.reloads,0)});
test('safe retry screen stays visible after switching tabs',async()=>{const h=harness(async()=>reply(null));await h.events.tick();h.document.hidden=true;h.events.visibilitychange();h.document.hidden=false;h.events.visibilitychange();assert.equal(h.document.documentElement.style.visibility,'visible')});

test('confirmed inactivity automatically reloads once after server clears stale cookie',async()=>{const h=harness(async()=>({status:401,ok:false,headers:{get:k=>k==='X-Shell-Session'?'inactive':null}}));await h.events.tick();await h.events.tick();assert.equal(h.state.reloads,1);assert.equal(h.document.documentElement.style.visibility,'hidden');assert.equal(h.state.replaced,false)});
