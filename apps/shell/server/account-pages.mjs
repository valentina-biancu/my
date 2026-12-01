// Connected views use the existing Shell stylesheet, not its synthetic state.
const names={clarify:'Clarify heart risk',navigate:'Navigate heart risk',prevent:'Prevent heart risk'};
const ref=/^[A-Za-z0-9_-]{1,128}$/;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const iso=s=>s===null||typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const date=s=>s===null?'Not available':new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeStyle:'short',timeZone:'UTC'}).format(new Date(s))+' UTC';
export function validatePurchases(items){
 if(!Array.isArray(items)||items.length>1000)throw Error('invalid_purchases');
 const ids=new Set();
 return items.map(x=>{
  if(!exact(x,['purchase_id','offer_code','name','payment_status','access_from','access_until','products'])||typeof x.purchase_id!=='string'||!ref.test(x.purchase_id)||ids.has(x.purchase_id)||
   ![...Object.keys(names),'navigator_bundle'].includes(x.offer_code)||typeof x.name!=='string'||!x.name.trim()||x.name.length>200||
   !['pending','paid','failed','partially_refunded','refunded','disputed'].includes(x.payment_status)||!iso(x.access_from)||!iso(x.access_until)||
   (x.access_from!==null&&x.access_until!==null&&x.access_until<x.access_from)||!Array.isArray(x.products)||x.products.length>3)throw Error('invalid_purchases');
  ids.add(x.purchase_id);const codes=new Set();
  const products=x.products.map(p=>{
   if(!exact(p,['code','can_open'])||!Object.hasOwn(names,p.code)||typeof p.can_open!=='boolean'||codes.has(p.code)||
    (x.offer_code!=='navigator_bundle'&&x.offer_code!==p.code)||(p.can_open&&x.payment_status!=='paid'))throw Error('invalid_purchases');
   codes.add(p.code);return {...p};
  });
  return {...x,products};
 });
}
export function routeFor(d){
 if(!exact(d,['page','workspace_id']))throw Error('invalid_destination');
 const fixed={home:'/',products:'/products',records:'/records',help:'/help'};
 if(d.workspace_id===null&&Object.hasOwn(fixed,d.page))return fixed[d.page];
 if(d.page==='workspace_overview'&&typeof d.workspace_id==='string'&&ref.test(d.workspace_id))return '/w/'+d.workspace_id;
 throw Error('invalid_destination');
}
export function destinationFor(url){
 if(url.search||url.hash)return null;
 const fixed={'/':'home','/products':'products','/records':'records','/help':'help'};
 if(Object.hasOwn(fixed,url.pathname))return {page:fixed[url.pathname],workspace_id:null};
 const m=/^\/w\/([A-Za-z0-9_-]{1,128})$/.exec(url.pathname);
 return m?{page:'workspace_overview',workspace_id:m[1]}:null;
}
const dates=p=>`<div class="dates"><strong>Access until ${esc(date(p.access_until))}</strong>Access from ${esc(date(p.access_from))}</div>`;
const returns='<nav class="row" aria-label="Return"><a class="navigator-control" href="/products">My Products</a><a class="navigator-control" href="/">My Navigator</a></nav>';
function page(title,body,status=200){return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)} · My Navigator</title><link rel="stylesheet" href="/style.css"><script src="/session-guard.mjs" defer></script></head><body><a class="skip" href="#main">Skip to content</a><div class="demo">Staging connection: Access and Shell. Product tools and Records are not connected.</div><header><a class="brand" href="/">My Navigator</a><nav aria-label="Account navigation"><a href="/products">My Products</a><a href="/records">Records</a><a href="/auth/logout">Sign out</a></nav></header><main id="main" tabindex="-1"><h1>${esc(title)}</h1>${body}</main><footer><span>HeartFirst by Shyntesy</span><a href="/help">Help with access</a></footer></body></html>`,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});}
const status=p=>p.products.some(x=>x.can_open)?'Paid access available':p.payment_status==='pending'?'Payment pending':'No paid tools available';
const card=p=>`<article class="card ${p.offer_code==='navigator_bundle'?'bundle':''}"><span class="tag">${status(p)}</span><h2 class="purchase-name">${esc(p.name)}</h2>${dates(p)}<a class="navigator-control" href="/w/${p.purchase_id}">View purchase</a></article>`;
export async function renderAccount({url,loadPurchases}){
 const destination=destinationFor(url);if(!destination)return page('Page unavailable',returns,404);
 if(destination.page==='records')return page('Records','<p>Your information has its own access. Records reading and downloads are not connected in this stage.</p>'+returns);
 if(destination.page==='help')return page('Help with access','<p>Sign out using the account menu. When returning, sign in through Access to receive a fresh email link. A service failure does not mean your purchases are gone.</p>'+returns);
 let items;
 try{items=validatePurchases(await loadPurchases());}catch{return page('Purchases unavailable','<p>We could not load your purchases. This does not mean you have no purchases. Please try again.</p>'+returns,503);}
 if(destination.page==='workspace_overview'){
  const p=items.find(x=>x.purchase_id===destination.workspace_id);
  if(!p)return page('Page unavailable','<p>This purchase is unavailable. No other purchase has been substituted.</p>'+returns,404);
  return page(p.name,dates(p)+`<p>${status(p)}</p><div class="cards">${p.products.map(x=>`<section class="card"><h2>${esc(names[x.code])}</h2><p>${x.can_open?'Access confirms this area is available for this purchase.':'Paid access to this area is unavailable.'}</p><p>Product connection follows in the next stage.</p></section>`).join('')}</div><p><a href="/records">About Records access</a></p>`+returns);
 }
 return page(destination.page==='home'?'My Navigator':'My Products','<p>Your purchases, supplied by Access. Each purchase keeps its own context.</p>'+(items.length?`<div class="cards">${items.map(card).join('')}</div>`:'<p>No purchases are linked to this account.</p>')+'<p><a href="/records">About Records access</a></p>');
}
