import {ensureRehearsalReviewTables,rehearsalReviewTable} from "../_shared/cancellation-policy.js";
import {rehearsalCalendars} from "../_shared/internal-rehearsal-calendar.js";
import {services} from "../_shared/service-catalog.js";
// Owner-authorized sandbox-only payment collection. Never uses a live key.
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"same-origin","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Checkout preview | The Tissue Theory</title><style>*{box-sizing:border-box}body{margin:0;background:#f7f2e8;color:#513d30;font:16px/1.6 Georgia,serif}main{max-width:740px;margin:32px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px}img{width:80px;mix-blend-mode:multiply}h1{font-size:26px;font-weight:400;letter-spacing:.12em}h2,h3{font-weight:400}section{padding:24px;background:#fffdf7;border:1px solid #c8b79c;margin:20px 0}.line{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e0d5c5;padding:13px 0}.muted,small{font:13px/1.6 system-ui,sans-serif;color:#726759}.good{color:#4d6548}.warn{color:#8a583f}a{color:#874934}button{padding:14px 20px;background:#a85c45;color:white;border:0;font:inherit}button:disabled{background:#c8b79c;color:#513d30}label{display:block;margin:12px 0}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><h1>THE TISSUE THEORY</h1><p class="muted">Business Desk · Checkout rehearsal</p></header><p><a href="/api/business-desk">← Return to Business Desk</a></p>'+s+'<p class="muted">Stripe sandbox only. No real money or customer receipt is sent. Technical test appointments are not massage services.</p></main></body></html>',{status,headers:H});
const allowed=({request,env})=>new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")&&/^sk_test_[A-Za-z0-9_]+$/.test(env.STRIPE_SECRET_KEY?.trim()||"")&&env.DB&&request.headers.get("Cf-Access-Jwt-Assertion");
async function read(env,path){const r=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY.trim(),Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Stripe read failed");const d=await r.json();if(d.livemode!==false)throw Error("Sandbox required");return d;}
const menus={signature:[60,10000,"Signature Bodywork"],extended:[90,14500,"Extended Signature Bodywork"]};
const extras={"0":"Restorative Foot Massage","1":"Head & Scalp Massage","2":"Restorative Facial Massage","3":"Assisted Stretching"};

const bookingSources=[
 {table:"internal_booking_tests",purpose:"internal-calendar-test"},
 ...rehearsalCalendars,
];
async function confirmedBookings(env,setup){
 const groups=await Promise.all(bookingSources.map(async ({table,purpose})=>{
  const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();
  if(!exists)return [];
  const columns="setup_id,slot,event_uri,invitee_uri,created_at";
  const query=`SELECT ${columns} FROM ${table} WHERE status='confirmed'`;
  const stmt=setup?env.DB.prepare(query+" AND setup_id=?").bind(setup):env.DB.prepare(query+" ORDER BY created_at DESC LIMIT 3");
  const {results}=await stmt.all();
  return (results||[]).map(row=>({...row,purpose}));
 }));
 return groups.flat().sort((a,b)=>b.created_at.localeCompare(a.created_at));
}
async function verifyRehearsalCalendar(env,row,rehearsalCalendar){
 const base="https://api.calendly.com/scheduled_events/";
 if(!row.event_uri?.startsWith(base)||!(/^[A-Za-z0-9-]+$/.test(row.event_uri.slice(base.length))))throw Error("Calendar reference invalid");
 const invitees=row.event_uri+"/invitees/";
 if(!row.invitee_uri?.startsWith(invitees)||!(/^[A-Za-z0-9-]+$/.test(row.invitee_uri.slice(invitees.length))))throw Error("Invitee reference invalid");
 const token=env.CALENDLY_API_TOKEN?.trim();
 if(!token||/[^\x21-\x7e]/.test(token))throw Error("Calendar unavailable");
 const get=async url=>{
  const response=await fetch(url,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});
  if(!response.ok)throw Error("Calendar unavailable");
  return (await response.json()).resource;
 };
 const [event,invitee]=await Promise.all([get(row.event_uri),get(row.invitee_uri)]);
 if(event?.uri!==row.event_uri||event.event_type!=="https://api.calendly.com/event_types/"+rehearsalCalendar.id
  ||event.status!=="active"||Date.parse(event.start_time)!==Date.parse(row.slot)
  ||Date.parse(event.end_time)-Date.parse(event.start_time)!==rehearsalCalendar.minutes*60000
  ||invitee?.uri!==row.invitee_uri||invitee.event!==row.event_uri||invitee.status!=="active"
  ||invitee.rescheduled||invitee.email!=="thetissuetheory@gmail.com")throw Error("Calendar booking not verified");
}
async function verifyBooking(env,r){
 if(!/^seti_[A-Za-z0-9]+$/.test(r.setup_id))throw Error("Invalid reference");
 const s=await read(env,"setup_intents/"+r.setup_id);
 if(s.id!==r.setup_id||s.status!=="succeeded"||s.metadata?.purpose!==r.purpose||s.metadata?.slot!==r.slot||!/^pm_[A-Za-z0-9]+$/.test(s.payment_method||"")||!/^cus_[A-Za-z0-9]+$/.test(s.customer||""))throw Error("Setup not verified");
 const p=await read(env,"payment_methods/"+s.payment_method);
 if(p.id!==s.payment_method||p.type!=="card"||p.customer!==s.customer)throw Error("Saved card not verified");
 const b=s.metadata.demo_base,e=s.metadata.demo_enhancement;
 if(!Object.hasOwn(menus,b)||!(e==="none"||Object.hasOwn(extras,e)))return {card:true,price:null,desc:"Earlier test — no service selection recorded"};
 const calendar=rehearsalCalendars.find(item=>item.purpose===r.purpose);
 if(calendar){
  const code=b+(e==="none"?"":"_plus");
  if(code!==calendar.service)throw Error("Unexpected rehearsal service");
  await verifyRehearsalCalendar(env,r,calendar);
  const service=services[calendar.service];
  return {card:true,price:service.cents,desc:calendar.minutes+"-minute internal rehearsal",duration:service.minutes,extra:e==="none"?"None":extras[e],customer:s.customer,method:s.payment_method};
 }
 const m=menus[b];
 return {card:true,price:m[1]+(e==="none"?0:2500),desc:m[2],duration:m[0]+(e==="none"?0:15),extra:e==="none"?"None":extras[e],customer:s.customer,method:s.payment_method};
}
function csrf(request){return (request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Host-tt-pay-csrf="))?.slice("__Host-tt-pay-csrf=".length);}
export async function onRequestGet(ctx){
 if(!allowed(ctx))return page("Private preview sign-in required.",403);
 const {env}=ctx;
 try{
 await ensureRehearsalReviewTables(env.DB);
 const rows=await confirmedBookings(env);
 const fmt=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
 const nonce=crypto.randomUUID();
 const cards=await Promise.all(rows.map(async r=>{
 let v={card:false,price:null,desc:"Not verified"};
 try{v=await verifyBooking(env,r);}catch{}
 const prior=await env.DB.prepare("SELECT state,amount,intent_id FROM internal_test_payments WHERE setup_id=?").bind(r.setup_id).first();
 let status=prior?"Payment attempted — review in Stripe":"No test payment recorded";
 let cls=prior?"warn":"";
 let receipt="";
 if(prior?.state==="paid"&&/^pi_[A-Za-z0-9]+$/.test(prior.intent_id||"")){
 try{const p=await read(env,"payment_intents/"+prior.intent_id);
 if(p.id===prior.intent_id&&p.status==="succeeded"&&p.currency==="usd"&&p.amount_received===prior.amount&&p.metadata?.purpose==="internal-session-payment"&&p.metadata?.setup_id===r.setup_id){
 status="Test payment succeeded · "+money(prior.amount);cls="good";
 if(typeof p.latest_charge==="string"&&/^ch_[A-Za-z0-9]+$/.test(p.latest_charge)){
 const c=await read(env,"charges/"+p.latest_charge);
 if(c.payment_intent===p.id&&c.currency==="usd"&&c.amount_refunded>0)status+=" · Refunded "+money(c.amount_refunded);
 if(c.payment_intent===p.id&&typeof c.receipt_url==="string"){const url=new URL(c.receipt_url);if(url.protocol==="https:"&&url.hostname==="pay.stripe.com")receipt='<p><a href="'+esc(url.href)+'" rel="noreferrer">View test receipt</a></p>';}
 }
 }
 }catch{}
 }
 const when=Number.isFinite(Date.parse(r.slot))?fmt.format(new Date(r.slot))+" ET":"Unknown";
 const review=await env.DB.prepare(`SELECT decision FROM ${rehearsalReviewTable} WHERE setup_id=?`).bind(r.setup_id).first();
 if(review&&!prior)status="Cancellation review recorded";
 const form=!prior&&!review&&v.card&&v.price!==null?'<form method="post"><input type="hidden" name="setup" value="'+esc(r.setup_id)+'"><input type="hidden" name="nonce" value="'+nonce+'"><input type="hidden" name="amount" value="'+v.price+'"><label><input type="checkbox" required name="approve" value="yes"> I approve a simulated '+money(v.price)+' Stripe test payment. No real money moves.</label><button>Collect '+money(v.price)+' in test mode</button></form>':'<button disabled>Test payment unavailable</button>';
 return '<section><p class="muted">Original internal test time: '+esc(when)+'</p><h3>'+esc(v.desc)+'</h3><div class="line"><span>Saved test card</span><strong class="'+(v.card?"good":"warn")+'">'+(v.card?"Verified":"Not verified")+'</strong></div><div class="line"><span>Demonstration duration</span><strong>'+(v.duration?v.duration+" minutes":"Not recorded")+'</strong></div><div class="line"><span>Enhancement</span><strong>'+esc(v.extra||"Not recorded")+'</strong></div><div class="line"><span>Example session amount</span><strong>'+(v.price===null?"Not recorded":money(v.price))+'</strong></div><p class="'+cls+'">'+esc(status)+'</p>'+receipt+form+'</section>';
 }));
 const response=page('<h2>Review test session payment</h2><p>Sandbox charges only. Prices come from the verified saved selection. Each setup can be submitted only once. Uncertain attempts must be reviewed in Stripe before taking any further action.</p>'+(cards.join("")||'<section><p>No confirmed internal test bookings yet.</p><a href="/api/live-test-calendar">Run an internal booking test</a></section>')+'<p><a href="https://dashboard.stripe.com/test/payments">Open Stripe test payments</a></p>');
 const headers=new Headers(response.headers);headers.set("Set-Cookie","__Host-tt-pay-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900");return new Response(response.body,{status:response.status,headers});
 }catch{return page("<h2>Checkout unavailable</h2><p>Unable to verify test records. No payment was attempted.</p>",503);}
}
export async function onRequestPost(ctx){
 if(!allowed(ctx))return page("Private preview sign-in required.",403);
 const {request,env}=ctx;
 const origin=request.headers.get("Origin");
 const fetchSite=request.headers.get("Sec-Fetch-Site");
 // Referrer-Policy: no-referrer can produce an opaque Origin on a same-origin form POST.
 if((origin!==new URL(request.url).origin&&!(origin==="null"&&fetchSite==="same-origin"))||fetchSite==="cross-site")return page("Invalid origin.",403);
 let setup="",locked=false;
 try{
 const f=await request.formData();setup=f.get("setup");
 if(typeof setup!=="string"||!/^seti_[A-Za-z0-9]+$/.test(setup)||!csrf(request)||f.get("nonce")!==csrf(request)||f.get("approve")!=="yes")return page("Invalid or expired approval. Return to checkout.",403);
 await ensureRehearsalReviewTables(env.DB);
 const rows=await confirmedBookings(env,setup);
 if(rows.length!==1)return page("Confirmed test booking not uniquely identified.",409);
 const [r]=rows;
 const v=await verifyBooking(env,r);
 if(!v.card||v.price===null||String(v.price)!==f.get("amount"))return page("Price or card not verified. No payment attempted.",409);
 const lock=await env.DB.prepare(`INSERT OR IGNORE INTO internal_test_payments(setup_id,amount,state) SELECT ?,?,'submitting' WHERE NOT EXISTS (SELECT 1 FROM ${rehearsalReviewTable} WHERE setup_id=?)`).bind(setup,v.price,setup).run();
 if(lock.meta?.changes!==1)return page("A payment attempt or cancellation review already exists. No payment was submitted.",409);
 locked=true;
 const params=new URLSearchParams({amount:String(v.price),currency:"usd",customer:v.customer,payment_method:v.method,confirm:"true",off_session:"true",description:"Internal technical test only — no massage service","metadata[purpose]":"internal-session-payment","metadata[setup_id]":setup});
 const res=await fetch("https://api.stripe.com/v1/payment_intents",{method:"POST",headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY.trim(),"Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":"tt-test-payment-"+setup},body:params,redirect:"manual"});
 const result=await res.json();
 const p=res.ok?result:result.error?.payment_intent;
 const valid=p?.livemode===false&&/^pi_[A-Za-z0-9]+$/.test(p.id||"")&&p.customer===v.customer&&p.payment_method===v.method&&p.currency==="usd"&&p.amount===v.price&&p.metadata?.purpose==="internal-session-payment"&&p.metadata?.setup_id===setup;
 const paid=res.ok&&valid&&p.status==="succeeded"&&p.amount_received===v.price;
 await env.DB.prepare("UPDATE internal_test_payments SET state=?,intent_id=? WHERE setup_id=? AND state='submitting'").bind(paid?"paid":"review",valid?p.id:null,setup).run();
 if(!paid){
 const error=result.error;
 const details=[error?.type,error?.code,error?.decline_code,error?.param,p?.status]
  .filter(value=>typeof value==="string"&&/^[A-Za-z0-9_.\[\]-]{1,80}$/.test(value));
 const diagnostic="Stripe HTTP "+res.status+(details.length?" · "+details.join(" / "):"");
 return page("<p>Test payment not verified as successful. Review Stripe before any further action. Duplicate submission blocked.</p><p>"+esc(diagnostic)+"</p>",409);
 }
 return new Response(null,{status:303,headers:{Location:"/api/checkout-preview","Cache-Control":"no-store"}});
 }catch{
 if(locked)try{await env.DB.prepare("UPDATE internal_test_payments SET state='review' WHERE setup_id=? AND state='submitting'").bind(setup).run();}catch{}
 return page(locked?"Payment outcome uncertain. Review Stripe; duplicate submission blocked.":"Unable to validate test payment. No payment submitted.",503);
 }
}
