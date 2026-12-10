// Internal test only. Explicit confirmation creates one technical calendar event; never charges.
import {rehearsalIntake,sandboxGoals} from "../_shared/rehearsal-intake.js";
import {calendlyRetryAt,currentCalendlyCooldown,rememberCalendlyCooldown} from "../_shared/calendly-cooldown.js";
import {services} from "../_shared/service-catalog.js";
import {matchesRehearsalCalendar,rehearsalCalendars} from "../_shared/internal-rehearsal-calendar.js";

const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const standardTest = {
 id:"34dd6eca-bef7-4e7f-a938-b8d16fa34802", minutes:15,
 path:"/api/live-test-calendar", purpose:"internal-calendar-test",
 table:"internal_booking_tests", location:"Internal technical test only — no physical appointment",
};
const calendarFor = request => {
 const path=new URL(request.url).pathname;
 return rehearsalCalendars.find(calendar=>calendar.path===path)||standardTest;
};
const eventUri = calendar => "https://api.calendly.com/event_types/"+calendar.id;
const calendarMatches = (calendar,event) => event?.uri===eventUri(calendar)&&event.active===true
 &&event.secret===true&&event.duration===calendar.minutes&&event.is_paid===false
 &&(calendar===standardTest||matchesRehearsalCalendar(event,calendar));
const selectionFor = (calendar,base,enh) => {
 const selected=selection(base,enh);
 return selected&&(calendar===standardTest||selected.minutes===calendar.minutes)?selected:null;
};
const csrfCookie = calendar => calendar===standardTest?"__Host-tt-live-csrf":"__Host-tt-rehearsal-"+calendar.minutes+"-csrf";
const recoveryCookie = calendar => "__Host-tt-rehearsal-"+calendar.minutes+"-setup";
const recoveryId = (request,calendar) => {
 const prefix=recoveryCookie(calendar)+"=";
 const value=(request.headers.get("Cookie")||"").split(";").map(entry=>entry.trim())
  .find(entry=>entry.startsWith(prefix))?.slice(prefix.length);
 return /^cs_test_[A-Za-z0-9]+$/.test(value||"") ? value : null;
};
const sandboxEmail="thetissuetheory@gmail.com";
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Internal live calendar | The Tissue Theory</title><style>*{box-sizing:border-box}body{background:#f7f2e8;color:#513d30;font:16px/1.5 Georgia,serif;margin:0}main{max-width:880px;margin:25px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px}header img{width:75px;mix-blend-mode:multiply}h1{font-weight:400;text-transform:uppercase;letter-spacing:.12em;font-size:28px}h2,h3{font-weight:400}.muted{color:#726759;font:13px/1.6 system-ui,sans-serif}section{background:#fffdf7;border:1px solid #c8b79c;padding:20px;margin:16px 0}fieldset{border:1px solid #c8b79c;margin:12px 0;padding:12px}select{max-width:100%;font:inherit;padding:8px;margin-top:6px}.times{display:grid;grid-template-columns:repeat(auto-fit,minmax(106px,1fr));gap:9px}.choice{position:relative;cursor:pointer}.choice input{position:absolute;opacity:0;width:1px;height:1px}.choice span{display:block;text-align:center;border:1px solid #c8b79c;padding:10px}.choice input:checked+span{background:#e8ede3;border-color:#65765e;color:#40573b}.choice input:focus-visible+span{outline:2px solid #a85c45}button{border:0;background:#a85c45;color:white;padding:14px 20px;font:inherit;cursor:pointer}a{color:#874934}@media(max-width:520px){main{padding:16px}section{padding:16px}.times{grid-template-columns:repeat(2,minmax(0,1fr))}}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><h1>The Tissue Theory</h1><p class="muted">Private technical test · Not a massage service</p></header>'+s+'<p class="muted">Technical test only. Confirming a test appointment creates a real calendar entry and may send an email to the business inbox. No payment or massage appointment.</p><a href="/brochure/">Return to website</a> · <a href="/api/booking-test">Simulated full-duration preview</a></main></body></html>',{status,headers:H});
const dateFmt=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"America/New_York"});
const timeFmt=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"});

const menus={signature:[60,100,"Signature Bodywork"],extended:[90,145,"Extended Signature Bodywork"]};
const additions=["Restorative Foot Massage","Head & Scalp Massage","Restorative Facial Massage","Assisted Stretching"];
function selection(base,enh){
 if(!Object.hasOwn(menus,base)||!["","0","1","2","3"].includes(enh))return null;
 const [minutes,price,name]=menus[base],plus=enh!=="";
 return {base,enh,minutes:minutes+(plus?15:0),price:price+(plus?25:0),name,extra:plus?additions[Number(enh)]:"None"};
}
const escapeText=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hidden=m=>'<input type="hidden" name="base" value="'+m.base+'"><input type="hidden" name="enhancement" value="'+m.enh+'">';
const summary=(m,calendar)=>'<section><div class="muted">Intended massage selection · demonstration only</div><h3>'+escapeText(m.name)+'</h3><p>'+m.minutes+' minutes · $'+m.price+'.00</p><p>Enhancement: '+escapeText(m.extra)+'</p><p><strong>Due today: $0.00</strong></p><p class="muted">The live calendar uses a hidden '+calendar.minutes+'-minute technical event for the rehearsal.</p></section>';
const selector=()=>'<h2>Choose your session</h2><p>Your body determines the approach. You simply choose the time.</p><form method="get"><section><h3>Session duration</h3><div class="times">'+Object.entries(menus).map(([key,v])=>'<label class="choice"><input type="radio" name="base" value="'+key+'" '+(key==="signature"?"checked":"")+' required><span>'+v[0]+' minutes · $'+v[1]+'<br><small>'+v[2]+'</small></span></label>').join("")+'</div></section><section><h3>Optional enhancement · 15 minutes / $25</h3><div class="times"><label class="choice"><input type="radio" name="enhancement" value="" checked><span>No enhancement</span></label>'+additions.map((name,i)=>'<label class="choice"><input type="radio" name="enhancement" value="'+i+'"><span>'+escapeText(name)+'</span></label>').join("")+'</div></section><button>View live technical test times</button></form>';

function rehearsalSelector(calendar){
 const base=calendar.minutes<90?"signature":"extended";
 const enhanced=calendar.service.endsWith("_plus");
 const choices=enhanced?'<label>Enhancement <select name="enhancement">'+
  additions.map((name,index)=>'<option value="'+index+'">'+escapeText(name)+'</option>').join("")+
  '</select></label>':'<input type="hidden" name="enhancement" value="">';
 return '<h2>'+calendar.minutes+'-minute booking rehearsal</h2><p>Use the hidden Calendly test event and a fictional Stripe card.</p>'+
  '<form method="get"><input type="hidden" name="base" value="'+base+'">'+choices+
  '<button>View rehearsal availability</button></form>';
}

function pausedByCalendly(retryAt){
 const eastern=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
 return page("<h2>Calendly booking temporarily paused</h2><p>Calendly asked us to wait until "+
  eastern.format(retryAt)+" Eastern before sending another booking. No appointment was made by this request.</p>"+
  '<a href="/api/booking-rehearsal">Return to booking</a>',503);
}

const bookingPath="/api/booking-rehearsal";

function unifiedBooking(request){
 const url=new URL(request.url);
 if(url.searchParams.has("service")){
  const calendar=rehearsalCalendars.find(item=>item.service===url.searchParams.get("service"));
  const enhancement=url.searchParams.get("enhancement");
  if(!calendar||!["0","1","2","3"].includes(enhancement))return page('<h2>Choose a valid session</h2><a href="'+bookingPath+'">Back to session selection</a>',400);
  const target=new URL(calendar.path,url.origin);
  target.searchParams.set("base",calendar.minutes<90?"signature":"extended");
  target.searchParams.set("enhancement",calendar.service.endsWith("_plus")?enhancement:"");
  return new Response(null,{status:303,headers:{Location:target.href,"Cache-Control":"no-store"}});
 }
 const cards=rehearsalCalendars.map(calendar=>{
  const service=services[calendar.service];
  return '<label class="choice"><input type="radio" name="service" value="'+calendar.service+'" '+(calendar.minutes===60?"checked":"")+' required><span><strong>'+
   service.minutes+' minutes</strong><br>'+escapeText(service.name)+'<br><small>$'+service.cents/100+'</small></span></label>';
 }).join("");
 const recovery=rehearsalCalendars.filter(calendar=>recoveryId(request,calendar))
  .map(calendar=>'<p><a href="'+calendar.path+'?resume=1">Check '+calendar.minutes+'-minute booking status</a></p>').join("");
 return page('<h2>Reserve your time</h2><p>Choose your session, then find an available time in the private Calendly rehearsal.</p>'+recovery+
  '<form method="get"><section><h3>Session duration</h3><div class="times">'+cards+'</div></section>'+
  '<section><label for="enhancement">Enhancement for 75- and 105-minute sessions</label> <select name="enhancement" id="enhancement">'+
  additions.map((name,index)=>'<option value="'+index+'">'+escapeText(name)+'</option>').join("")+
  '</select></section><button>View available times</button></form>');
}

function rehearsalQuestions(){
 return '<fieldset><legend>Fictional client details</legend>'+
  '<p>Test Client · sandbox@example.com · 202-555-0142</p>'+
  '<p><label for="first-visit">Is this your first visit?</label> <select name="first_visit" id="first-visit" required><option value="yes">Yes</option><option value="no">No</option></select></p>'+
  '<p><label for="goal">What are your main goals for this session?</label> <select name="goal" id="goal">'+
  Object.entries(sandboxGoals).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join("")+
  '</select></p><p class="muted">Use fictional answers and omit sensitive medical details.</p>'+
  '<p><label><input type="checkbox" name="policy" value="yes" required> I agree to provide at least 24 hours’ notice. The first late cancellation or missed appointment is waived. Subsequent occurrences may incur 50% of the scheduled session price.</label></p></fieldset>';
}

export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 if(new URL(request.url).pathname===bookingPath)return unifiedBooking(request);
 const calendar=calendarFor(request), uri=eventUri(calendar);
 const params0=new URL(request.url).searchParams;
 const resume=params0.get("resume")==="1"&&calendar!==standardTest;
 const requestedSession=resume?recoveryId(request,calendar):params0.get("session_id");
 if(resume&&!requestedSession)return page('<h2>No saved rehearsal to resume</h2><a href="'+bookingPath+'">Choose a session</a>',404);
 if(!resume&&!params0.has("base")&&!params0.has("session_id")&&!params0.has("slot"))return page(calendar===standardTest?selector():calendar.minutes!==60?rehearsalSelector(calendar):'<h2>60-minute booking rehearsal</h2><p>Use the hidden Calendly test event and a fictional Stripe card.</p><a href="/api/internal-rehearsal?base=signature&amp;enhancement=">View rehearsal availability</a>');
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return page("Invalid configuration.",503);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Read-only request failed");return r.json();};
 try{
 const account=await get("users/me");if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")return page("Account verification failed.",503);
 const e=(await get("event_types/"+calendar.id)).resource;
 if(!calendarMatches(calendar,e))return page("Internal test event is not in the required hidden, active, unpaid state.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection))return page("Unexpected availability response.",503);
 const slots=[...new Set(data.collection.filter(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&Date.parse(x.start_time)>=start.getTime()&&Date.parse(x.start_time)<end.getTime()).map(x=>new Date(x.start_time).toISOString()))].sort();
 const params=new URL(request.url).searchParams;
 const session=requestedSession;
 if(session){
 if(!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test session.",400);
 const s=await stripe(env,"checkout/sessions/"+session);
 if(resume&&s.id===session&&s.mode==="setup"&&s.metadata?.purpose===calendar.purpose&&s.status!=="complete")
  return page('<h2>Appointment not confirmed</h2><p>Card setup has not completed. If you closed Stripe, start a fresh rehearsal.</p><a href="'+bookingPath+'">Choose a session</a>',409);
 if(s.id!==session||s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!==calendar.purpose||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Test authorization not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 if(si.id!==s.setup_intent||si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!==calendar.purpose||si.metadata?.slot!==s.metadata.slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||""))return page("Test authorization not verified.",409);
 const m=selectionFor(calendar,s.metadata.demo_base,s.metadata.demo_enhancement==="none"?"":s.metadata.demo_enhancement);
 if(!m||si.metadata?.demo_base!==s.metadata.demo_base||si.metadata?.demo_enhancement!==s.metadata.demo_enhancement)return page("Test service selection not verified. Start a new test.",409);
 if(resume){
  const table=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(calendar.table).first();
  const existing=table?await env.DB.prepare(`SELECT status FROM ${calendar.table} WHERE setup_id=?`).bind(si.id).first():null;
  if(existing?.status==="confirmed")return page('<h2>Internal test appointment confirmed</h2><p>Your appointment was already recorded. Due at booking: $0.</p><a href="'+bookingPath+'">Return to booking</a>');
  if(existing)return page('<h2>Appointment requires review</h2><p>The booking result needs to be checked in Business Desk. A repeat submission is blocked.</p><a href="/api/reservation-ledger">Open the reservation ledger</a>',409);
 }
 const stillAvailable=slots.includes(s.metadata.slot);
 const nonce=crypto.randomUUID();
 const form=stillAvailable?'<form method="post" action="'+calendar.path+'"><input type="hidden" name="action" value="confirm"><input type="hidden" name="session" value="'+session+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="confirm_test" value="yes" required> Create a real '+calendar.minutes+'-minute internal technical test calendar entry and send any standard confirmation to the business inbox. No massage or payment.</label></p><button>Confirm internal test appointment</button></form>':'<p>Choose a new time before booking.</p>';
 return new Response(page('<h2>Test card saved successfully.</h2>'+summary(m,calendar)+'<section><p>Stripe setup: succeeded</p><p>Calendar recheck: '+(stillAvailable?'Selected time still available':'Selected time unavailable or outside test window')+'</p><p>Due today: $0</p>'+ (stillAvailable?'<p>'+dateFmt.format(new Date(s.metadata.slot))+' · '+timeFmt.format(new Date(s.metadata.slot))+' Eastern</p>':'')+form+'</section><a href="'+calendar.path+'">Return to test calendar</a>').body,{headers:{...H,"Set-Cookie":csrfCookie(calendar)+"="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});
 }
 const m=selectionFor(calendar,params.get("base"),params.get("enhancement"));
 if(!m)return page("Choose a valid example session. <a href=\""+calendar.path+"\">Start again</a>",400);
 const choice=params.get("slot");
 if(choice){if(!slots.includes(choice))return page('<h2>Time unavailable</h2><p>Choose a fresh test time.</p><a href="'+calendar.path+'">Refresh available times</a>',409);
 const nonce=crypto.randomUUID();
 return new Response(page('<h2>Test time verified</h2>'+summary(m,calendar)+'<section><h3>'+dateFmt.format(new Date(choice))+'</h3><p>'+timeFmt.format(new Date(choice))+' Eastern · '+calendar.minutes+'-minute technical test</p><p>Calendly availability rechecked successfully. No appointment has been reserved.</p><form method="post">'+hidden(m)+'<input type="hidden" name="slot" value="'+choice+'"><input type="hidden" name="nonce" value="'+nonce+'">'+(calendar===standardTest?"":rehearsalQuestions())+'<p><label><input type="checkbox" name="consent" value="yes" required> I authorize saving a fictional Stripe test card only. No payment or appointment is created.</label></p><button>Continue to secure test card setup</button></form></section><a href="'+calendar.path+'">Choose another time</a>').body,{headers:{...H,"Set-Cookie":csrfCookie(calendar)+"="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});}
 const groups=new Map();for(const s of slots){const day=dateFmt.format(new Date(s));if(!groups.has(day))groups.set(day,[]);groups.get(day).push(s);}
 const cards=[...groups].map(([day,times])=>'<section><h3>'+day+'</h3><div class="times">'+times.map(s=>'<label class="choice"><input type="radio" name="slot" value="'+s+'" required><span>'+timeFmt.format(new Date(s))+'</span></label>').join("")+'</div></section>').join("");
 return page('<h2>Choose a live test time</h2>'+summary(m,calendar)+'<p>Actual Calendly availability for the hidden '+calendar.minutes+'-minute technical event. All times Eastern.</p><p class="muted">'+slots.length+' available times returned · six-day future window</p>'+ (slots.length?'<form method="get">'+hidden(m)+cards+'<button>Verify selected test time</button></form>':'<p>No available times returned.</p>'));
 }catch{return page('<h2>Availability unavailable</h2><p>Live availability could not be retrieved. No simulated times are substituted.</p><a href="'+calendar.path+'">Retry</a>',503);}
}
async function stripe(env,path,params,key){
 const token=env.STRIPE_SECRET_KEY.trim();
 const fail=s=>{const e=new Error("Stripe sandbox request failed");e.safe=s;throw e;};
 if(!/^sk_test_[A-Za-z0-9_]+$/.test(token))fail("Invalid sandbox key formatting");
 const h={Authorization:"Bearer "+token,Accept:"application/json"};
 if(params){h["Content-Type"]="application/x-www-form-urlencoded";h["Idempotency-Key"]=key;}
 let r;
 try{r=await fetch("https://api.stripe.com/v1/"+path,{method:params?"POST":"GET",headers:h,body:params?new URLSearchParams(params):undefined,redirect:"manual"});}catch{fail("Stripe network request failed before HTTP response");}
 if(r.status>=300&&r.status<400)fail("Stripe returned redirect HTTP "+r.status+" (not followed)");
 let d;try{d=await r.json();}catch{fail("Stripe returned non-JSON HTTP "+r.status);}
 if(!r.ok)fail([r.status,d.error?.type,d.error?.code,d.error?.param].filter(x=>typeof x==="number"||(typeof x==="string"&&/^[a-zA-Z0-9_\[\].-]{1,100}$/.test(x))).join(" / "));
 if(d.livemode!==false)fail(d.livemode===true?"Unexpected live object — blocked":"Stripe response did not explicitly confirm test mode");
 if(path==="customers"&&!/^cus_[A-Za-z0-9]+$/.test(d.id||""))fail("Unexpected customer identifier");
 return d;
}
export async function onRequestPost({request,env}){
 const u=new URL(request.url), calendar=calendarFor(request), uri=eventUri(calendar);
 if(!u.hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const origin=request.headers.get("Origin");if((origin&&origin!=="null"&&origin!==u.origin)||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Invalid origin.",403);
 let stage="Form validation";
 try{
 const f=await request.formData(),slot=f.get("slot"),nonce=f.get("nonce");
 const prefix=csrfCookie(calendar)+"=";
 const cookie=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length);
 if(f.get("action")==="confirm"){
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("confirm_test")!=="yes")return page("Expired or missing confirmation.",403);
 return await confirmInternal(env,f.get("session"),calendar);
 }
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("consent")!=="yes"||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Invalid or expired test selection.",400);
 const m=selectionFor(calendar,f.get("base"),f.get("enhancement"));
 if(!m)return page("Invalid example session.",400);
 const questionMetadata={};
 if(calendar!==standardTest){
  const visit=f.get("first_visit"),goal=f.get("goal");
  if(!["yes","no"].includes(visit)||typeof goal!=="string"||!Object.hasOwn(sandboxGoals,goal)||f.get("policy")!=="yes")return page("Complete the fictional client details and cancellation agreement.",400);
  Object.assign(questionMetadata,{
   "setup_intent_data[metadata][first_visit]":visit,
   "setup_intent_data[metadata][demo_goal]":goal,
   "setup_intent_data[metadata][policy]":"accepted",
  });
 }
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok){const e=new Error("Calendar request failed");e.safe="HTTP "+r.status;throw e;}return r.json();};
 stage="Calendly account";const account=await get("users/me");stage="Calendly event";const event=(await get("event_types/"+calendar.id)).resource;
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||!calendarMatches(calendar,event))return page("Internal test event configuration changed.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 stage="Calendly availability";const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Time unavailable. Choose another test time.",409);
 if(calendar!==standardTest){
 const paused=await currentCalendlyCooldown(env.DB);
 if(paused)return pausedByCalendly(paused);
 }
 stage="Stripe customer";const c=await stripe(env,"customers",{email:"sandbox@example.com",name:"Internal technical test"},"tt-live-customer-"+nonce);
 stage="Stripe checkout session";const s=await stripe(env,"checkout/sessions",{mode:"setup",currency:"usd",...questionMetadata,"allowed_payment_method_types[0]":"card",...(calendar!==standardTest?{"wallet_options[link][display]":"never"}:{}),customer:c.id,"metadata[purpose]":calendar.purpose,"metadata[slot]":slot,"metadata[demo_base]":m.base,"metadata[demo_enhancement]":m.enh===""?"none":m.enh,"setup_intent_data[metadata][demo_base]":m.base,"setup_intent_data[metadata][demo_enhancement]":m.enh===""?"none":m.enh,"setup_intent_data[metadata][purpose]":calendar.purpose,"setup_intent_data[metadata][slot]":slot,success_url:u.origin+u.pathname+"?session_id={CHECKOUT_SESSION_ID}",cancel_url:u.origin+u.pathname},"tt-live-setup-"+nonce);
 stage="Checkout redirect";const target=new URL(s.url);if(target.protocol!=="https:"||target.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout host");
 const headers={Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"};
 if(calendar!==standardTest){
  if(!/^cs_test_[A-Za-z0-9]+$/.test(s.id||""))throw Error("Invalid test session");
  headers["Set-Cookie"]=recoveryCookie(calendar)+"="+s.id+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600";
 }
 return new Response(null,{status:303,headers});
 }catch(e){return page("<h2>Test card setup diagnostic</h2><p>Failed at: "+stage+"</p><p>"+(e.safe||"No additional safe error details")+"</p><p>No appointment or payment created.</p><a href=\""+calendar.path+"\">Retry test</a>",503);}
}
async function confirmInternal(env,session,calendar){
 const email=sandboxEmail, uri=eventUri(calendar);
 if(typeof session!=="string"||!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test reference.",400);
 let stage="Stripe verification";
 try{
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.id!==session||s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!==calendar.purpose||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Card setup not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 const slot=s.metadata.slot;
 const m=selectionFor(calendar,s.metadata.demo_base,s.metadata.demo_enhancement==="none"?"":s.metadata.demo_enhancement);
 if(!m||si.metadata?.demo_base!==s.metadata.demo_base||si.metadata?.demo_enhancement!==s.metadata.demo_enhancement)return page("Test service selection not verified.",409);
 if(si.id!==s.setup_intent||si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!==calendar.purpose||si.metadata?.slot!==slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||"")||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Card setup not verified.",409);
 if(calendar!==standardTest){
 const pm=await stripe(env,"payment_methods/"+si.payment_method);
 if(pm.id!==si.payment_method||pm.customer!==si.customer||pm.type!=="card")return page("Test card attachment not verified.",409);
 }
 stage="Test ledger";
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${calendar.table} (setup_id TEXT PRIMARY KEY, slot TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('submitting','confirmed','needs_review')), event_uri TEXT, invitee_uri TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`).run();
 const prior=await env.DB.prepare(`SELECT status FROM ${calendar.table} WHERE setup_id=? OR slot=?`).bind(si.id,slot).first();
 if(prior)return page(prior.status==="confirmed"?"This internal test appointment was already recorded. No duplicate created.":"An earlier booking attempt exists. Check Calendly before retrying; no duplicate submitted.",409);
 stage="Calendly verification";
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async p=>{const r=await fetch("https://api.calendly.com/"+p,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Calendly read failed");return r.json();};
 const account=await get("users/me"),e=(await get("event_types/"+calendar.id)).resource;
 const {location}=calendar;
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||!calendarMatches(calendar,e)||!e.locations?.some(x=>x.kind==="physical"&&x.location===location)||(calendar===standardTest&&e.custom_questions?.some(x=>x.enabled&&x.required)))return page("Internal event settings changed. Booking blocked.",409);
 const answers=calendar===standardTest?[]:rehearsalIntake(e.custom_questions||[],si.metadata,email);
 if(!answers)return page("A required Calendly test question could not be matched. No appointment created.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Selected time unavailable. No appointment created.",409);
 if(calendar!==standardTest){
 const paused=await currentCalendlyCooldown(env.DB);
 if(paused)return pausedByCalendly(paused);
 }
 stage="Duplicate prevention";
 const lock=await env.DB.prepare(`INSERT OR IGNORE INTO ${calendar.table}(setup_id,slot,status) VALUES(?,?,'submitting')`).bind(si.id,slot).run();
 if(lock.meta?.changes!==1)return page("Test already attempted. No duplicate submitted.",409);
 stage="Calendly booking";
 try{
 const r=await fetch("https://api.calendly.com/invitees",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({event_type:uri,start_time:slot,invitee:{name:"Internal Technical Test",email,timezone:"America/New_York"},location:{kind:"physical",location},...(answers.length?{questions_and_answers:answers}:{})})});
 if(r.status!==201){
 await env.DB.prepare(`UPDATE ${calendar.table} SET status='needs_review' WHERE setup_id=?`).bind(si.id).run();
 if(r.status===429){
  const retryAt=calendlyRetryAt(r.headers.get("Retry-After"));
  await rememberCalendlyCooldown(env.DB,retryAt);
  const message=retryAt?"Calendly provided a retry window. Further rehearsal submissions are paused until it passes.":"Calendly did not provide a retry time.";
  return page("<h2>Calendly rate limit reached</h2><p>"+message+"</p><p>This attempt is locked. Verify its status in the ledger before choosing a new time.</p>",503);
 }
 return page("Calendly returned HTTP "+r.status+". Check Calendly before retrying; duplicate protection is active.",503);
 }
 const x=(await r.json()).resource;
 if(x?.status!=="active"||x.email!==email||!/^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+$/.test(x.event||"")||typeof x.uri!=="string"||!x.uri.startsWith(x.event+"/invitees/"))throw Error("Unexpected confirmation");
 const intakeVerified=answers.length>0&&answers.every(expected=>x.questions_and_answers?.some(actual=>
  actual.position===expected.position&&actual.answer?.trim()===expected.answer.trim()));
 await env.DB.prepare(`UPDATE ${calendar.table} SET status='confirmed',event_uri=?,invitee_uri=? WHERE setup_id=? AND status='submitting'`).bind(x.event,x.uri,si.id).run();
 return page('<h2>Internal test appointment confirmed.</h2>'+summary(m,calendar)+'<section><h3>'+dateFmt.format(new Date(slot))+'</h3><p>'+timeFmt.format(new Date(slot))+' Eastern · '+calendar.minutes+' minutes</p><p>Stripe test card: verified</p><p>Calendly appointment: created</p><p>Test ledger: recorded</p><p>Confirmation destination: business inbox</p><p>Amount charged: $0</p>'+(answers.length?'<p>Calendly intake answers: '+(intakeVerified?'verified':'sent for verification')+'</p>':'')+'</section><p>Check your Calendly calendar and business inbox. This is not a massage appointment.</p>');
 }catch{await env.DB.prepare(`UPDATE ${calendar.table} SET status='needs_review' WHERE setup_id=? AND status='submitting'`).bind(si.id).run();return page("Booking result uncertain. Check Calendly before retrying. No duplicate request will be submitted for this slot.",503);}
 }catch{return page("Internal test stopped at: "+stage+". Check Calendly before retrying if a booking was attempted.",503);}
}
