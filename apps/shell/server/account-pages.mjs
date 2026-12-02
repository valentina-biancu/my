import {accountView,navigatorPage,returns,publicPage} from '../ui/navigator.mjs';
// The private Access response remains validated before the v4.6-derived views render.
const names={clarify:'Clarify heart risk',navigate:'Navigate heart risk',prevent:'Prevent heart risk'};
const ref=/^[A-Za-z0-9_-]{1,128}$/;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const iso=s=>s===null||typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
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
export {publicPage};
export async function renderAccount({url,loadPurchases}){
 if(!destinationFor(url))return navigatorPage({title:'Page unavailable',status:404,body:'<h1>Page unavailable.</h1>'+returns()});
 let items;
 try{items=validatePurchases(await loadPurchases());}catch{return navigatorPage({title:'Purchases unavailable',authenticated:true,status:503,body:'<h1>Purchases unavailable</h1><p>We could not load your purchases. This does not mean you have no purchases. Please try again.</p>'+returns()});}
 return accountView(url,items);
}
