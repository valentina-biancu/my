// Local, synthetic preview only. Never imported by the integration module.
import {createServer} from 'node:http';
import {createIntegrationProduct} from '../src/product.mjs';
const port = Number(process.env.PORT ?? 4310);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('invalid_preview_port');
const origin = `http://127.0.0.1:${port}`;
const identity = Object.freeze({customer_id:'synthetic-account'});
const examples = {
  active:{access:'active',canRead:true},
  ended:{access:'ended',canRead:true},
  denied:{access:'active',canRead:false},
  unavailable:{access:'active',canRead:true}
};
const render = createIntegrationProduct({
  authorize:async ({workspaceId}) => examples[workspaceId] ? {
    workspaceId,purchaseId:`synthetic-${workspaceId}`,product:'prevent',...examples[workspaceId],
    recordTarget:{case_id:'synthetic-case',record_id:'synthetic-record',version_id:'synthetic-v1'}
  } : null,
  readRecord:async ({workspaceId}) => {
    if (workspaceId === 'unavailable') throw Error('synthetic_outage');
    return {text:'Fictional test entry: this text came from a synthetic in-process adapter. No Access, Records, database or AWS service was contacted.'};
  }
});
createServer(async (req,res) => {
  try {
    if (req.headers.host !== new URL(origin).host || req.method !== 'GET') {res.writeHead(404);res.end();return;}
    const url = new URL(req.url,origin);
    let response;
    if(url.pathname === '/') response = new Response('<!doctype html><html lang="en"><title>Local integration preview</title><h1>Local synthetic preview</h1><p>No sign-in or live service connection. No data is saved.</p><ul>'+Object.keys(examples).map(id=>`<li><a href="/integration/${id}">${id}</a></li>`).join('')+'</ul>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
    else if(url.pathname === '/auth/logout') response = new Response('Local preview: no authenticated session exists to sign out. Return to http://127.0.0.1:'+port,{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
    else response = await render({url,identity});
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
  } catch {res.writeHead(500,{'Content-Type':'text/plain'});res.end('Preview unavailable');}
}).listen(port,'127.0.0.1',()=>console.log(`Synthetic integration preview: ${origin} (no live services; no saving)`));
