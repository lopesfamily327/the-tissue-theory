import {rehearsalCalendars} from "../_shared/internal-rehearsal-calendar.js";
// Preview only, read-only business desk. No clinical data or live payments.
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Business Desk | The Tissue Theory</title><style>*{box-sizing:border-box}body{margin:0;background:#f7f2e8;color:#513d30;font:16px/1.6 Georgia,serif}main{max-width:1080px;margin:auto;padding:28px}header{display:flex;align-items:center;gap:20px;border-bottom:1px solid #b9a487;padding:15px 0 25px}header img{width:82px;mix-blend-mode:multiply}h1{font-weight:400;font-size:26px;letter-spacing:.1em;margin:0}h2{font-weight:400;font-size:32px;margin:10px 0}h3{font-weight:400;font-size:22px;margin:0 0 12px}.eyebrow,small{font:12px/1.6 system-ui,sans-serif;color:#726759}.eyebrow{text-transform:uppercase;letter-spacing:.15em}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin:20px 0}.tile,section{background:#fffdf7;border:1px solid #c8b79c;padding:22px}.tile strong{display:block;font-weight:400;font-size:28px}.tile a{display:inline-block;margin-top:12px;color:#874934;text-underline-offset:4px}.intro{padding:24px 0}.button{display:inline-block;background:#a85c45;color:white;padding:12px 20px;text-decoration:none}.good{color:#4d6548}.warn{color:#8a583f}section{margin:18px 0}.appointment{display:grid;grid-template-columns:minmax(90px,1fr) 2fr auto;gap:16px;align-items:center;padding:14px 0;border-bottom:1px solid #e0d5c5}.appointment strong,.appointment small{display:block}.appointment strong{font-weight:400}.appointment span{font:13px system-ui,sans-serif}@media(max-width:550px){.appointment{grid-template-columns:1fr 2fr}.appointment span{grid-column:2}}footer{margin-top:28px}a{color:#874934}@media(max-width:550px){main{padding:16px}header img{width:60px}h1{font-size:20px}}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><div><h1>THE TISSUE THEORY</h1><div class="eyebrow">Private Business Desk · Test mode</div></div></header>'+s+'<footer><small>Internal preview only. No patient records, health information or live payment actions. Owner-only development environment. Production launch is not approved.</small></footer></main></body></html>',{status,headers:H});

const userUri="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843";
const testType="https://api.calendly.com/event_types/34dd6eca-bef7-4e7f-a938-b8d16fa34802";
const dayFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"});
const dayKey=d=>{const p=Object.fromEntries(dayFmt.formatToParts(d).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;};
const timeFmt=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",hour:"numeric",minute:"2-digit"});
const dateFmt=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric"});
async function schedule(env){
 const now=new Date(),today=dayKey(now),until=new Date(now.getTime()+8*86400000);
 const last=dayKey(new Date(now.getTime()+6*86400000+12*3600000));
 const nextDays=new Set(Array.from({length:7},(_,i)=>{const d=new Date(today+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);}));
 const get=async (path)=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+env.CALENDLY_API_TOKEN.trim(),Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Calendar HTTP "+r.status);return r.json();};
 try{
 const q=new URLSearchParams({user:userUri,status:"active",min_start_time:new Date(now.getTime()-36*3600000).toISOString(),max_start_time:until.toISOString(),sort:"start_time:asc",count:"100"});
 const data=await get("scheduled_events?"+q);
 if(!Array.isArray(data.collection))throw Error("Invalid calendar response");
 // Only display allowlisted technical events; never display unrelated appointments, names, or invitee contact details.
 const rehearsalTypes=new Map(rehearsalCalendars.map(c=>["https://api.calendly.com/event_types/"+c.id,c.minutes]));
 const entries=data.collection.filter(e=>(e.event_type===testType||rehearsalTypes.has(e.event_type))&&e.status==="active"&&Number.isFinite(Date.parse(e.start_time))&&Number.isFinite(Date.parse(e.end_time))&&nextDays.has(dayKey(new Date(e.start_time)))).sort((a,b)=>Date.parse(a.start_time)-Date.parse(b.start_time));
 const incomplete=Boolean(data.pagination?.next_page||data.pagination?.next_page_token);
 const render=arr=>arr.length?arr.map(e=>'<div class="appointment"><div><small>'+esc(dateFmt.format(new Date(e.start_time)))+'</small><strong>'+esc(timeFmt.format(new Date(e.start_time)))+'</strong></div><div><strong>'+(rehearsalTypes.has(e.event_type)?'Internal booking rehearsal':'Internal technical test')+'</strong><small>'+(rehearsalTypes.get(e.event_type)||15)+'-minute test · No massage service</small></div><span class="good">Scheduled</span></div>').join(""):'<p>No matching technical test appointments found.</p>';
 return '<section><div class="eyebrow">Live Calendly · Eastern time</div><h3>Today’s appointments</h3>'+render(entries.filter(e=>dayKey(new Date(e.start_time))===today))+'<h3 style="margin-top:24px">Upcoming six days</h3>'+render(entries.filter(e=>dayKey(new Date(e.start_time))!==today))+'<p><a href="https://calendly.com/app">Manage calendar in Calendly</a></p><small>Only active internal technical events are displayed. '+(incomplete?'Results incomplete; check Calendly for the full schedule. ':'')+'No names, contact details or clinical records are copied. Refresh to update.</small></section>';
 }catch(e){return '<section><h3>Today’s appointments</h3><p class="warn">Live schedule unavailable. '+( /^Calendar HTTP \\d{3}$/.test(e.message)?esc(e.message)+". ":"")+' Check Calendly directly; unavailable is not the same as no appointments.</p><a href="https://calendly.com/app">Open Calendly</a></section>';}
}


const usd=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);
async function stripeRead(env,path){
 if(!/^sk_test_[A-Za-z0-9_]+$/.test(env.STRIPE_SECRET_KEY?.trim()||""))throw Error("Sandbox required");
 const r=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY.trim(),Accept:"application/json"},redirect:"manual"});
 if(!r.ok)throw Error("Stripe HTTP "+r.status);
 return r.json();
}
async function cardCheck(env){
 try{
 const table=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='internal_booking_tests'").first();
 const rows=table?(await env.DB.prepare("SELECT setup_id,slot FROM internal_booking_tests WHERE status='confirmed' ORDER BY created_at DESC LIMIT 3").all()).results||[]:[];
 const fmt=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
 const items=await Promise.all(rows.map(async r=>{
 let status="Not verified",cls="warn";
 try{
 if(!/^seti_[A-Za-z0-9]+$/.test(r.setup_id))throw Error("Invalid reference");
 const s=await stripeRead(env,"setup_intents/"+r.setup_id);
 if(s.id===r.setup_id&&s.livemode===false&&s.status==="succeeded"&&s.metadata?.purpose==="internal-calendar-test"&&s.metadata?.slot===r.slot&&/^pm_[A-Za-z0-9]+$/.test(s.payment_method||"")&&/^cus_[A-Za-z0-9]+$/.test(s.customer||"")){
 const p=await stripeRead(env,"payment_methods/"+s.payment_method);
 if(p.id===s.payment_method&&p.livemode===false&&p.type==="card"&&p.customer===s.customer){status="Test card saved";cls="good";}
 else status="Card no longer verified";
 }
 }catch{}
 const when=Number.isFinite(Date.parse(r.slot))?fmt.format(new Date(r.slot))+" ET":"Unknown";
 return '<div class="appointment"><div><small>Original test time</small><strong>'+esc(when)+'</strong></div><div>Internal technical test<small>Payment method verification only</small></div><span class="'+cls+'">'+status+'</span></div>';
 }));
 return '<section><div class="eyebrow">Stripe · Sandbox</div><h3>Card on file</h3>'+(items.join("")||'<p>No confirmed internal test records found.</p>')+'<small>Checks up to three saved test cards against Stripe. Card numbers, contact details and payment identifiers are not displayed. Saving a card is not a payment or guarantee of future payment.</small></section>';
 }catch{return '<section><h3>Card on file</h3><p>Unable to verify test card records.</p></section>';}
}
async function collections(env){
 // Stripe charge creation date, Eastern time. Gross captured less recorded refunds, not profit or payout.
 const now=new Date(),today=dayKey(now),year=today.slice(0,4);
 const week=new Date(today+"T12:00:00Z");week.setUTCDate(week.getUTCDate()-((week.getUTCDay()+6)%7));const monday=week.toISOString().slice(0,10);
 const month=today.slice(0,7);
 const totals={today:[0,0],week:[0,0],month:[0,0],year:[0,0]};
 let cursor="",complete=false;
 try{
 // Include a one-day UTC margin before New Year's Eastern midnight.
 const earliest=Math.floor(Date.parse((Number(year)-1)+"-12-31T00:00:00Z")/1000);
 for(let i=0;i<10;i++){
 const q=new URLSearchParams({limit:"100","created[gte]":String(earliest),"created[lte]":String(Math.floor(now.getTime()/1000))});
 if(cursor)q.set("starting_after",cursor);
 const d=await stripeRead(env,"charges?"+q);
 if(d.object!=="list"||!Array.isArray(d.data)||d.data.some(c=>c.livemode!==false))throw Error("Unexpected Stripe response");
 for(const c of d.data){
 if(c.currency!=="usd"||c.status!=="succeeded"||c.paid!==true||!Number.isInteger(c.amount_captured)||!Number.isInteger(c.amount_refunded)||!Number.isInteger(c.created))continue;
 const k=dayKey(new Date(c.created*1000));
 if(k>today)continue;
 const add=t=>{totals[t][0]+=c.amount_captured;totals[t][1]+=c.amount_refunded;};
 if(k===today)add("today");
 if(k>=monday)add("week");
 if(k.slice(0,7)===month)add("month");
 if(k.slice(0,4)===year)add("year");
 }
 if(d.has_more===false){complete=true;break;}
 const next=d.data.at(-1)?.id;
 if(!/^ch_[A-Za-z0-9]+$/.test(next||"")||next===cursor)break;
 cursor=next;
 }
 if(!complete)return '<section><h3>Stripe test collections</h3><p>Report exceeds the preview retrieval limit. Full totals are unavailable; use Stripe reports.</p><a href="https://dashboard.stripe.com/test/payments">Open Stripe</a></section>';
 const names=[["today","Today"],["week","This week"],["month","This month"],["year","This year"]];
 return '<section><div class="eyebrow">Financial overview · Sandbox only</div><h3>Stripe test collections</h3><div class="grid">'+names.map(([k,label])=>'<div class="tile"><small>'+label+'</small><strong>'+usd(totals[k][0]-totals[k][1])+'</strong><small>Captured '+usd(totals[k][0])+' · Refunded '+usd(totals[k][1])+'</small></div>').join("")+'</div><small>All successful captured USD charges in this Stripe test account, grouped by charge creation date in Eastern time; week starts Monday. Refunds reduce the original charge period, not the refund date. Excludes non-USD charges. Before fees, disputes and taxes; not net profit, bank payouts, or accounting revenue. Test amounts are not real income.</small><p><a href="https://dashboard.stripe.com/test/payments">View test payments in Stripe</a></p></section>';
 }catch{return '<section><h3>Stripe test collections</h3><p>Report unavailable. No zero balance is assumed.</p><a href="https://dashboard.stripe.com/test/payments">View Stripe directly</a></section>';}
}

export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const date=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"America/New_York"}).format(new Date());
 let records="Unavailable",review="Unavailable",calendar="Not verified",stripe="Not verified";
 try{
 const counts=await Promise.all(["internal_booking_tests",...rehearsalCalendars.map(c=>c.table)].map(async table=>{
  const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();
  return exists?env.DB.prepare(`SELECT COUNT(*) total,SUM(CASE WHEN status IN ('needs_review','submitting') THEN 1 ELSE 0 END) review FROM ${table}`).first():null;
 }));
 records=String(counts.reduce((sum,row)=>sum+(row?.total||0),0));
 review=String(counts.reduce((sum,row)=>sum+(row?.review||0),0));
 }catch{}
 const diagnostic=async(url,token,validate)=>{
 if(!token||/[^\x21-\x7e]/.test(token))return {ok:false,detail:"Credential missing or invalid format"};
 let r;try{r=await fetch(url,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});}catch{return {ok:false,detail:"Network request failed"};}
 if(!r.ok)return {ok:false,detail:"HTTP "+r.status+(r.status>=300&&r.status<400?" · redirect not followed":"")};
 try{return validate(await r.json())?{ok:true,detail:"Verified now"}:{ok:false,detail:"Unexpected API response"};}catch{return {ok:false,detail:"Invalid API response"};}
 };
 const [cal,st]=await Promise.all([
 diagnostic("https://api.calendly.com/users/me",env.CALENDLY_API_TOKEN?.trim(),d=>d.resource?.uri===userUri),
 diagnostic("https://api.stripe.com/v1/balance",env.STRIPE_SECRET_KEY?.trim(),d=>d.object==="balance"&&d.livemode===false)
 ]);
 calendar=cal.ok?"Connected":"Not verified";
 stripe=st.ok?"Sandbox connected":"Not verified";
 const agenda=calendar==="Connected"?await schedule(env):'<section><h3>Today’s appointments</h3><p>Calendar connection not verified. <a href="https://calendly.com/app">Open Calendly</a></p></section>';
 const [cards,financial]=st.ok?await Promise.all([cardCheck(env),collections(env)]):["<section><h3>Card on file</h3><p>Stripe connection not verified.</p></section>","<section><h3>Stripe test collections</h3><p>Stripe connection not verified.</p></section>"];
 const tile=(label,value,desc,link,text)=>'<div class="tile"><small>'+label+'</small><strong>'+esc(value)+'</strong><small>'+desc+'</small>'+(link?'<br><a href="'+link+'">'+text+'</a>':'')+'</div>';
 return page('<div class="intro"><div class="eyebrow">'+esc(date)+'</div><h2>Your business at a glance.</h2><p>Manage scheduling and payments without another client-record system.</p><a class="button" href="/api/business-desk">Refresh</a></div><div class="grid">'+tile("Calendly",calendar,cal.detail,"https://calendly.com/app","Manage appointments")+tile("Stripe",stripe,st.detail,"https://dashboard.stripe.com/test/dashboard","Open Stripe test dashboard")+tile("Internal booking records",records,"All technical test attempts, not a count of active appointments","/api/reservation-ledger","View test appointments")+tile("Booking attempts requiring review",review,"Local incomplete or uncertain test records","/api/reservation-ledger","Review test ledger")+'</div>'+agenda+cards+financial+'<section><h3>Business tools</h3><div class="grid">'+tile("Schedule","Appointments","Check availability, reschedule or cancel in Calendly.","https://calendly.com/app","Open Calendly")+tile("Payments","Checkout","Review the saved test card and approve a sandbox-only payment.","/api/checkout-preview","Review checkout")+tile("Cancellation policy","Review","First qualifying occurrence waived; later occurrences may incur 50% after manual approval.","/api/reservation-ledger","Open policy calculator")+tile("Financial reporting","Test totals","See captured and refunded USD test payments above.","https://dashboard.stripe.com/test/dashboard","View Stripe test activity")+'</div></section><section><h3>Website &amp; booking</h3><p><a class="button" href="/api/reserve-preview">Unified booking rehearsal</a></p><p class="eyebrow">Simulated full-duration calendar · No real appointment</p><p><a href="/brochure/">Brochure preview</a> · <a href="/api/live-test-calendar">15-minute technical test</a> · '+rehearsalCalendars.map(c=>'<a href="'+c.path+'">'+c.minutes+'-minute rehearsal</a>').join(" · ")+' · <a href="/api/owner-access-check">Owner authentication check</a></p></section>');
}
