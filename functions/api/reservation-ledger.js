import {cancellationDecision,classifyCancellation} from "../_shared/cancellation-policy.js";
import {services} from "../_shared/service-catalog.js";
import {rehearsalCalendars} from "../_shared/internal-rehearsal-calendar.js";
// Read-only dashboard, dedicated sandbox records only. No payment or scheduling mutations.
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>"$"+(Number(n||0)/100).toFixed(2);
const names={signature:"Signature · 60 min",signature_plus:"Signature + enhancement · 75 min",extended:"Extended · 90 min",extended_plus:"Extended + enhancement · 105 min"};
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Private reservation ledger | The Tissue Theory</title><style>*{box-sizing:border-box}body{background:#f7f2e8;color:#513d30;font:16px/1.5 Georgia,serif;margin:0}main{max-width:1180px;margin:30px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px}header img{width:75px;mix-blend-mode:multiply}h1{font-size:28px;letter-spacing:.12em;font-weight:400;text-transform:uppercase}h2{font-size:26px;font-weight:400}h3{font-weight:400}.eyebrow,small,th{font:12px/1.5 system-ui,sans-serif;color:#726759}.eyebrow{letter-spacing:.14em;text-transform:uppercase}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin:20px 0}.metric,section{background:#fffdf7;border:1px solid #c8b79c;padding:20px}.metric strong{display:block;font-size:28px;font-weight:400}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:12px;border-bottom:1px solid #e0d5c5;white-space:nowrap}.saved{color:#4d6548}.pending{color:#8a583f}a{color:#874934}fieldset{border:1px solid #c8b79c;margin:16px 0;padding:14px}fieldset label{display:block;margin:8px 0}input{accent-color:#65765e}button{background:#a85c45;color:white;border:0;padding:12px 20px;font:inherit;cursor:pointer}.review-result{background:#e8ede3;border:1px solid #65765e;padding:16px;margin:16px 0}nav{display:flex;gap:20px;flex-wrap:wrap;margin:18px 0}footer{font:12px system-ui,sans-serif;color:#726759;margin:20px 0}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><h1>The Tissue Theory</h1><div class="eyebrow">Private reservation ledger · Sandbox</div></header>'+s+'<footer>Fictional records only. No live appointments, payments or cancellation fees can be created from this dashboard.</footer></main></body></html>',{status,headers:H});

async function internalAppointments(env){
 const fmt=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
 let rows;
 try{
 const tables=[
  {name:"internal_booking_tests",id:"34dd6eca-bef7-4e7f-a938-b8d16fa34802",minutes:15},
  ...rehearsalCalendars.map(({table,id,minutes})=>({name:table,id,minutes})),
 ];
 const groups=await Promise.all(tables.map(async ({name,id,minutes})=>{
  const table=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first();
  if(!table)return [];
  const {results}=await env.DB.prepare(`SELECT slot,status,event_uri,invitee_uri FROM ${name} ORDER BY slot DESC LIMIT 3`).all();
  return (results||[]).map(row=>({...row,id,minutes}));
 }));
 rows=groups.flat().sort((a,b)=>b.slot.localeCompare(a.slot)).slice(0,6);
 }catch{return '<section><h3>Internal technical appointments</h3><p>Test ledger unavailable.</p></section>';}
 const token=env.CALENDLY_API_TOKEN?.trim();
 const safeEvent=/^https:\/\/api\.calendly\.com\/scheduled_events\/[a-zA-Z0-9-]+$/;
 let verified=false;
 async function read(url){const r=await fetch(url,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Read failed");return (await r.json()).resource;}
 if(token&&!/[^\x21-\x7e]/.test(token)){
 try{verified=(await read("https://api.calendly.com/users/me"))?.uri==="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843";}catch{}
 }
 const output=await Promise.all(rows.map(async r=>{
 let state="Not verified",when=Number.isFinite(Date.parse(r.slot))?fmt.format(new Date(r.slot))+" ET":"Unknown";
 if(r.status==="submitting"||r.status==="needs_review")state="Review required — do not retry blindly";
 else if(verified&&safeEvent.test(r.event_uri||"")){
 try{
 const safeInvitee=/^https:\/\/api\.calendly\.com\/scheduled_events\/[a-zA-Z0-9-]+\/invitees\/[a-zA-Z0-9-]+$/;
 let eventUri=r.event_uri,inviteeUri=r.invitee_uri,seen=new Set(),moved=false;
 for(let hop=0;hop<4;hop++){
 if(!safeEvent.test(eventUri)||!safeInvitee.test(inviteeUri||"")||!inviteeUri.startsWith(eventUri+"/invitees/")||seen.has(inviteeUri)){state="Record mismatch — review";break;}
 seen.add(inviteeUri);
 const [e,v]=await Promise.all([read(eventUri),read(inviteeUri)]);
 if(e?.uri!==eventUri||e.event_type!=="https://api.calendly.com/event_types/"+r.id||v?.uri!==inviteeUri||v.event!==eventUri||v.email!=="thetissuetheory@gmail.com"||!Number.isFinite(Date.parse(e.start_time))||(!moved&&Date.parse(e.start_time)!==Date.parse(r.slot))){state="Record mismatch — review";break;}
 if(v.rescheduled===true&&v.new_invitee){
 if(!safeInvitee.test(v.new_invitee)){state="Reschedule reference unavailable — review";break;}
 const next=await read(v.new_invitee);
 if(next?.uri!==v.new_invitee||next.old_invitee!==inviteeUri||next.email!==v.email||!safeEvent.test(next.event||"")||!next.uri.startsWith(next.event+"/invitees/")){state="Reschedule link mismatch — review";break;}
 inviteeUri=next.uri;eventUri=next.event;moved=true;state="Further reschedules — review";continue;
 }
 when=fmt.format(new Date(e.start_time))+" ET";
 state=v.status==="canceled"||e.status==="canceled"?"Cancelled in Calendly":v.status==="active"&&e.status==="active"?(moved?"Rescheduled · confirmed in Calendly":"Confirmed in Calendly"):"Unknown Calendly status";
 if(state==="Cancelled in Calendly"){
  const notice=classifyCancellation(e.start_time,v.cancellation?.created_at||e.cancellation?.created_at);
  if(notice)state+=notice==="timely_cancel"?" · 24 hours or more notice":" · Less than 24 hours notice";
 }
 if(v.rescheduled===true&&!v.new_invitee)state="Rescheduled — replacement not available";
 break;
 }
 }catch{state="Calendly unavailable — not verified";}

 }
 return '<tr><td>'+esc(when)+'</td><td>'+r.minutes+'-minute internal technical test</td><td>Verified during booking attempt</td><td>'+esc(r.status)+'</td><td>'+esc(state)+'</td><td>$0.00</td></tr>';
 }));
 return '<section style="margin:20px 0"><div class="eyebrow">Live calendar connection · test only</div><h3>Internal technical appointments</h3><p>Current status and linked reschedules are checked directly with Calendly whenever you open or refresh this page. These are not massage appointments.</p><p><a href="/api/reservation-ledger">Refresh appointment status</a> · <a href="/api/live-test-calendar">Internal booking test</a></p><div class="scroll"><table><thead><tr><th>Appointment (Eastern)</th><th>Type</th><th>Test card</th><th>Local record</th><th>Current Calendly status</th><th>Charged by test</th></tr></thead><tbody>'+(output.join("")||'<tr><td colspan="6">No internal booking records found.</td></tr>')+'</tbody></table></div><small>Up to 6 recent records across technical event types. Read-only status refresh; follows up to three verified reschedule links. Unresolved records are flagged for review. No health data or card identifiers displayed.</small></section>';
}

export async function onRequestGet({request,env}){
 const host=new URL(request.url).hostname;
 if(!host.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB)return page("Unavailable",404);
 // Cloudflare Access must protect preview deployments. Refuse requests without its assertion header.
 // This header check is defense in depth, not independent JWT signature verification.
 if(!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const q=new URL(request.url).searchParams;
 const service=q.get("service")||"signature",event=q.get("event")||"late_cancel",prior=q.get("prior")||"unknown";
 const prices=Object.fromEntries(Object.entries(services).map(([key,item])=>[key,item.cents]));
 const assessment=cancellationDecision(service,event,prior);
 const radio=(n,v,label,checked)=>'<label><input type="radio" name="'+n+'" value="'+v+'" '+(checked?'checked':'')+' required> '+label+'</label>';
 const labels={timely:"No fee for timely cancellation",verify_history:"Review history first",waive:"First qualifying occurrence waived",review_fee:"Proposed fee "+money(assessment?.cents)};
 const details={timely:"No charge proposed for this example.",verify_history:"Verify previous qualifying occurrences before deciding.",waive:"No charge proposed for this example.",review_fee:"Verify card consent and obtain owner approval before any future charge."};
 const result=!q.has("service")?"":!assessment?'<p>Invalid example selection.</p>':'<div class="review-result"><strong>'+labels[assessment.decision]+'</strong><p>'+details[assessment.decision]+'</p><small>Simulation only. No review saved and no card charged.</small></div>';
 const calculator='<section style="margin-top:16px"><h3>Cancellation review practice</h3><p>Use hypothetical cases only. This tool does not determine actual client history or submit charges.</p><form method="get" action="/api/reservation-ledger"><fieldset><legend>Session reserved</legend>'+Object.keys(prices).map(k=>radio("service",k,names[k]+" · "+money(prices[k]),service===k)).join("")+'</fieldset><fieldset><legend>What happened?</legend>'+radio("event","timely_cancel","Cancelled at least 24 hours before appointment",event==="timely_cancel")+radio("event","late_cancel","Cancelled less than 24 hours before appointment",event==="late_cancel")+radio("event","no_show","No-show",event==="no_show")+'</fieldset><fieldset><legend>Previous qualifying occurrences</legend>'+radio("prior","unknown","Not yet verified",prior==="unknown")+radio("prior","first","None — first qualifying occurrence",prior==="first")+radio("prior","repeat","One or more verified previous occurrences",prior==="repeat")+'</fieldset><button>Calculate proposed fee</button></form>'+result+'</section>';
 const where="c.email = 'sandbox@example.com' AND r.consent_version IN ('sandbox-v1','sandbox-flow-v1','sandbox-design-v1','sandbox-calendar-v1','sandbox-client-v1','sandbox-unified-v2')";
 try{
 const internal=await internalAppointments(env);
 const summary=await env.DB.prepare("SELECT COUNT(*) total, SUM(CASE WHEN r.status='card_saved' THEN 1 ELSE 0 END) saved, SUM(CASE WHEN r.status='pending' THEN 1 ELSE 0 END) pending, SUM(CASE WHEN r.status='card_saved' THEN r.amount_cents ELSE 0 END) saved_value FROM reservations r JOIN clients c ON c.id=r.client_id WHERE "+where).first();
 const rows=(await env.DB.prepare("SELECT r.service_code,r.amount_cents,r.starts_at,r.created_at,r.status,CASE WHEN r.stripe_setup_intent_id IS NOT NULL AND r.stripe_payment_method_id IS NOT NULL THEN 1 ELSE 0 END AS card_verified,cr.decision AS review_decision FROM reservations r JOIN clients c ON c.id=r.client_id LEFT JOIN cancellation_reviews cr ON cr.reservation_id=r.id WHERE "+where+" ORDER BY r.created_at DESC LIMIT 100").all()).results||[];
 const metric=(label,value)=>'<div class="metric"><small>'+label+'</small><strong>'+value+'</strong></div>';
 const list=rows.map(r=>'<tr><td>Test Client</td><td>'+esc(names[r.service_code]||"Unknown")+'</td><td>'+esc(r.starts_at?r.starts_at.slice(0,16).replace("T"," ")+" ET":"Not selected")+'</td><td>'+money(r.amount_cents)+'</td><td class="'+(r.card_verified?"saved":"pending")+'">'+(r.card_verified?"Saved":"Not verified")+'</td><td>'+esc(r.status==="card_saved"?"Card saved · not booked":r.status)+'</td><td>'+esc(r.review_decision||"None")+'</td><td>'+esc(r.created_at)+'</td></tr>').join("");
 return page('<nav><a href="/api/booking-test">Booking preview</a><a href="/api/availability-check">Availability diagnostic</a><a href="/api/reservation-ledger">Refresh ledger</a></nav>'+internal+'<h2>Simulated reservations at a glance</h2><p>These simulated massage reservations are not confirmed appointments. Session value is not revenue collected.</p><div class="metrics">'+metric("Test records",Number(summary?.total||0))+metric("Cards saved",Number(summary?.saved||0))+metric("Awaiting card",Number(summary?.pending||0))+metric("Card-saved session value",money(summary?.saved_value))+metric("Payments collected by this ledger","$0.00")+'</div><section><h3>Recent test reservations</h3><div class="scroll"><table><thead><tr><th>Client</th><th>Service</th><th>Example appointment</th><th>Price</th><th>Card</th><th>Reservation status</th><th>Cancellation review</th><th>Created (UTC)</th></tr></thead><tbody>'+ (list||'<tr><td colspan="8">No fictional records yet.</td></tr>')+'</tbody></table></div><small>Showing up to 100 most recent records. No card identifiers or contact details are displayed.</small></section><section style="margin-top:16px"><h3>Cancellation policy reference</h3><p>First qualifying late cancellation or no-show: waived. Subsequent qualifying occurrences: 50% of the reserved session price, subject to owner review.</p><p>60 min: $50 · 75 min: $62.50 · 90 min: $72.50 · 105 min: $85.</p><small>Review actions and charging are not enabled.</small></section>'+calculator);
 }catch{return page("Unable to retrieve the test ledger. No changes made.",503);}
}