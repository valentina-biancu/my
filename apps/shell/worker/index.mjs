import {createShellHttpHost,shellAccessAdapter} from '../server/auth-http.mjs';
import {routeFor,destinationFor,renderAccount,publicPage} from '../server/account-pages.mjs';
import stylesheet from '../ui/navigator.css';
import browserScript from '../ui/browser.js.txt';
import {navigatorPage} from '../ui/navigator.mjs';
import guard from '../ui/session-guard.js.txt';
async function key(value,algorithm,usages){
 if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw Error('configuration_unavailable');
 const bytes=Uint8Array.from(value.match(/../g),h=>parseInt(h,16));
 return crypto.subtle.importKey('raw',bytes,algorithm,false,usages);
}
const unavailable=()=>new Response('My Navigator is unavailable. Please try again later.',{status:503,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'}});
export default {
 async fetch(request,env){
  try{
   if(env.APP_ENV!=='staging')return unavailable(); // No production activation in this slice.
   const policy=JSON.parse(env.SHELL_HOST_CONFIG);
   if(policy.environment!=='staging'||!policy.origin?.startsWith('https://')||new URL(policy.origin).origin!==policy.origin||
    !Array.isArray(policy.destinations)||policy.destinations.join('|')!=='home|products|workspace_overview|records|help')return unavailable();
   const url=new URL(request.url);if(url.origin!==policy.origin)return new Response('Not found',{status:404});
   if(request.method==='GET'&&!url.search&&['/style.css','/session-guard.mjs','/navigator.mjs'].includes(url.pathname)){
    return new Response(url.pathname==='/style.css'?stylesheet:url.pathname==='/navigator.mjs'?browserScript:guard,{headers:{'Content-Type':url.pathname==='/style.css'?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   }
   if(!env.SHELL_AUTH_LIMIT?.limit||!env.ACCESS?.fetch||env.SHELL_COOKIE_KEY===env.SHELL_CSRF_KEY)return unavailable();
   const cookieKey=await key(env.SHELL_COOKIE_KEY,{name:'AES-GCM'},['encrypt','decrypt']);
   const csrfKey=await key(env.SHELL_CSRF_KEY,{name:'HMAC',hash:'SHA-256'},['sign']);
   const handle=createShellHttpHost({clientOptions:{...policy,key:cookieKey,access:shellAccessAdapter(env.ACCESS)},csrfKey,routeFor,destinationFor,renderAccount,renderPublic:publicPage,
    renderMessage:(title,body,status=200)=>navigatorPage({title,body,status}),
    allowAuthRequest:async req=>{
     const ip=req.headers.get('CF-Connecting-IP');if(!ip)return false;
     const digest=await crypto.subtle.sign('HMAC',csrfKey,new TextEncoder().encode('shell-auth-rate:'+ip));
     const k=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
     return (await env.SHELL_AUTH_LIMIT.limit({key:k})).success===true;
    }});
   const response=await handle(request);
   if(response.status===200&&(response.headers.get('Content-Type')??'').startsWith('text/html')){
    const text=await response.text();
    if(text.includes('<script src="/session-guard.mjs" defer></script>')){
     const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
     const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
     const headers=new Headers(response.headers);headers.set('X-Shell-View',digest);
     return new Response(text.replace('</head>',`<meta name="shell-view" content="${digest}"></head>`),{status:response.status,headers});
    }
    return new Response(text,{status:response.status,headers:response.headers});
   }
   return response;
  }catch{return unavailable();}
 }
};
