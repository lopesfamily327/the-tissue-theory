import {questions} from "./_shared/client-intake.js";
import {takeClientBookingAttempt} from "./_shared/client-booking-throttle.js";
import {clientCalendarIssues} from "./_shared/client-calendar.js";
import {calendlyRetryAt,currentCalendlyCooldown,rememberCalendlyCooldown} from "./_shared/calendly-cooldown.js";
import {ensurePreviewBookingSchema} from "./_shared/client-booking-schema.js";
import {clientBookingConfig} from "./_shared/client-booking-config.js";
import {verifyOwner} from "./_shared/owner-access.js";
import {availableStarts,services} from "./_shared/service-catalog.js";
import {enhancements} from "./_shared/rehearsal-intake.js";

const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"same-origin",
 "X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const path="/book";
const cookieName="__Host-tt-client-booking";
const day=86400000;
const consentVersion="booking-policy-2026-12";
const eastern=new Intl.DateTimeFormat("en-US",{dateStyle:"full",timeStyle:"short",timeZone:"America/New_York"});
const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=cents=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
const date=value=>eastern.format(new Date(value))+" ET";
const validId=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const cookie=request=>(request.headers.get("Cookie")||"").split(";").map(item=>item.trim())
 .find(item=>item.startsWith(cookieName+"="))?.slice(cookieName.length+1);
const setCookie=id=>cookieName+"="+id+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=7200";
const page=(title,body,status=200,extra={})=>new Response(
 '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>'+escape(title)+' | The Tissue Theory</title><style>*{box-sizing:border-box}body{margin:0;background:#f7f2e8;color:#513d30;font:17px/1.55 Georgia,serif}main{max-width:680px;margin:auto;padding:24px}header{text-align:center;border-bottom:1px solid #c8b79c;padding-bottom:18px}header img{width:74px}h1,h2{font-weight:400}fieldset,section{border:1px solid #c8b79c;background:#fffdf7;padding:18px;margin:16px 0}label{display:block;margin:10px 0}input:not([type=radio],[type=checkbox]),select{display:block;width:100%;font:inherit;padding:9px}button{min-height:44px;background:#954b38;color:white;border:0;padding:10px 16px;font:inherit;cursor:pointer}a{color:#874934}</style>'+
 '<main><header><a href="/" aria-label="The Tissue Theory home"><img src="/assets/header-logo.png" alt=""></a><div>The Tissue Theory · Stafford, Virginia</div></header><h1>'+escape(title)+'</h1>'+body+
 '<p><a href="/book?new=1">Choose a session</a></p></main></html>',{status,headers:{...headers,...extra}});
const unavailable=()=>page("Booking is unavailable","<p>Please contact The Tissue Theory for assistance.</p>",503);
const pausePage=retryAt=>page("Booking is temporarily paused",
 "<p>Online booking is temporarily unavailable. "+(retryAt?"Please try again after "+escape(date(retryAt))+".":"Please try again later.")+"</p>",503);
const namedService=key=>typeof key==="string"&&Object.hasOwn(services,key);
const statusUrl=id=>path+"?booking="+id;
const redirect=(location,extra={})=>new Response(null,{status:303,headers:{Location:location,"Cache-Control":"no-store",...extra}});

async function calendly(config,endpoint,body){
 const response=await fetch("https://api.calendly.com/"+endpoint,{
  method:body?"POST":"GET",redirect:"manual",
  headers:{Authorization:"Bearer "+config.calendarToken,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},
  body:body?JSON.stringify(body):undefined,
 });
 if(response.status===429){
  const retryAt=calendlyRetryAt(response.headers.get("Retry-After"));
  await rememberCalendlyCooldown(config.db,retryAt);
  const error=new Error("Calendly booking limit reached");
  error.calendlyLimited=true;
  error.retryAt=retryAt;
  throw error;
 }
 if(response.status!==(body?201:200))throw Error("Calendly unavailable");
 return response.json();
}

async function stripe(config,endpoint,values,key){
 const response=await fetch("https://api.stripe.com/v1/"+endpoint,{
  method:values?"POST":"GET",redirect:"manual",
  headers:{Authorization:"Bearer "+config.stripeKey,...(values?{"Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":key}:{})},
  body:values?new URLSearchParams(values):undefined,
 });
 const result=await response.json();
 if(!response.ok||result.livemode!==config.live)throw Error("Stripe mode or request failed");
 return result;
}

async function calendarAndTimes(config,service){
 const eventId=config.ids[service];
 const eventUri="https://api.calendly.com/event_types/"+eventId;
 const [account,result]=await Promise.all([calendly(config,"users/me"),calendly(config,"event_types/"+eventId)]);
 const event=result.resource;
 if(account.resource?.uri!==config.owner||event?.active!==true||clientCalendarIssues(config,service,event).length)
  throw Error("Calendar configuration changed");
 const start=Date.now()+day,end=start+6*day;
 const query=new URLSearchParams({event_type:eventUri,start_time:new Date(start).toISOString(),end_time:new Date(end).toISOString()});
 const availability=await calendly(config,"event_type_available_times?"+query);
 return {event,times:availableStarts(availability.collection,start,end).map(time=>new Date(time).toISOString())};
}

function details(form,config){
 const read=(key,length)=>{
  const value=form.get(key);
  return typeof value==="string"&&value.trim().length<=length?value.trim():"";
 };
 const first=config.live?read("first",60):"Test";
 const last=config.live?read("last",60):"Client";
 const email=config.live?read("email",180):"thetissuetheory@gmail.com";
 const phone=config.live?read("phone",24):"202-555-0142";
 const visit=read("visit",3);
 const goal=({relax:"Relaxation",mobility:"Mobility",recovery:"Recovery"})[read("goal",12)];
 const service=read("service",40),slot=read("slot",28),enhancement=read("enhancement",60);
 if(!first||!last||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\+?[\d ()-]{7,24}$/.test(phone)||!["yes","no"].includes(visit)
  ||!namedService(service)||!slot||form.get("consent")!=="yes"||form.get("policy")!=="yes"
  ||(service.endsWith("_plus")&&!enhancements.includes(enhancement)))return null;
 return {first,last,email,phone,visit,goal:typeof goal==="string"?goal:null,service,slot,enhancement:service.endsWith("_plus")?enhancement:null};
}

function chooseService(){
 return page("Reserve your time","<form method=get><fieldset><legend>Session</legend>"+
  Object.entries(services).map(([key,item],index)=>'<label><input type=radio name=service '+(index===0?"checked ":"")+'value="'+key+'"> '+escape(item.name)+" · "+item.minutes+" minutes · "+money(item.cents)+"</label>").join("")+
  "</fieldset><button>See available times</button></form>");
}

async function renderTimes(config,service){
 const retryAt=await currentCalendlyCooldown(config.db);
 if(retryAt)return pausePage(retryAt);
 const {times}=await calendarAndTimes(config,service);
 if(!times.length)return page("No times are available","<p>Check back for new appointments.</p>");
 const id=crypto.randomUUID();
 const options=times.map(time=>'<option value="'+time+'">'+escape(date(time))+"</option>").join("");
 const extras=service.endsWith("_plus")?'<label>Enhancement<select name=enhancement>'+
  enhancements.map(item=>'<option>'+escape(item)+'</option>').join("")+"</select></label>":"";
 const fields=config.live?
  '<label>First name<input name=first autocomplete=given-name maxlength=60 required></label><label>Last name<input name=last autocomplete=family-name maxlength=60 required></label>'+
  '<label>Email<input name=email type=email maxlength=180 required autocomplete=email></label><label>Phone<input name=phone type=tel maxlength=24 required autocomplete=tel></label>':
  "<p>Owner sandbox preview. Fictional contact details are supplied automatically.</p>";
 return page(services[service].name,'<form method=post><input type=hidden name=id value="'+id+'"><input type=hidden name=service value="'+service+
  '"><fieldset><legend>Choose a time</legend><label>Appointment time<select name=slot required>'+options+"</select></label>"+extras+"</fieldset>"+
  "<fieldset><legend>Your appointment details</legend>"+fields+'<label>Is this your first visit?<select name=visit><option value=yes>Yes</option><option value=no>No</option></select></label>'+
  '<label>Main goal<select name=goal><option value="">Prefer not to answer</option><option value=relax>Relaxation</option><option value=mobility>Mobility</option><option value=recovery>Recovery</option></select></label></fieldset>'+
  '<p>Session price: '+money(services[service].cents)+' · Due at booking: $0</p>'+
  '<label><input type=checkbox name=policy value=yes required> I agree to give 24 hours’ notice to cancel or reschedule. The first late cancellation or no-show is waived. A later occurrence may incur half the scheduled price.</label>'+
  '<label><input type=checkbox name=consent value=yes required> Save my card securely for payment after my appointment and any applicable cancellation fee. No payment is collected at booking.</label>'+
  '<button>Continue to secure card setup</button></form>',200,{"Set-Cookie":setCookie(id)});
}

async function setup(request,config,id,form){
 const body=details(form,config);
 if(!body)return page("Check your booking details","<p>Return to booking and complete the required selections.</p>",400);
 const retryAt=await currentCalendlyCooldown(config.db);
 if(retryAt)return pausePage(retryAt);
 if(config.live){
  const attempt=await takeClientBookingAttempt(config.db,config.rateLimitKey,request.headers.get("CF-Connecting-IP"));
  if(!attempt.ok){
   const extra=attempt.retryAt?{"Retry-After":String(Math.max(1,Math.ceil((attempt.retryAt-Date.now())/1000)))}:{};
   return page("Booking temporarily unavailable","<p>Please try again in a few minutes. No appointment or charge was made.</p>",429,extra);
  }
 }
 const {event,times}=await calendarAndTimes(config,body.service);
 if(!times.includes(body.slot))return page("This time is no longer available","<p>Please choose another appointment time.</p>",409);
 const now=Date.now(),end=new Date(Date.parse(body.slot)+services[body.service].minutes*60000).toISOString();
 const row={first_name:body.first,last_name:body.last,email:body.email,phone:body.phone,first_visit:body.visit,goal:body.goal,enhancement:body.enhancement};
 questions(event,row,config.live);
 const hold=await config.db.prepare(`INSERT OR IGNORE INTO client_booking_requests
  (id,service_code,start_time,end_time,first_name,last_name,email,phone,first_visit,goal,enhancement,consent_version,created_at,hold_until)
  SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (
   SELECT 1 FROM client_booking_requests WHERE start_time<? AND end_time>?
   AND (status IN ('submitting','review') OR (status='pending' AND hold_until>?))
   AND NOT EXISTS (SELECT 1 FROM client_booking_releases WHERE booking_id=client_booking_requests.id)
  ) AND NOT EXISTS (
   SELECT 1 FROM client_booking_requests WHERE email=? COLLATE NOCASE AND status='pending' AND hold_until>?
  )`).bind(id,body.service,body.slot,end,body.first,body.last,body.email,body.phone,body.visit,body.goal,body.enhancement,consentVersion,now,now+50*60000,end,body.slot,now,body.email,now).run();
 if(hold.meta?.changes!==1){
  const existing=await config.db.prepare("SELECT id FROM client_booking_requests WHERE id=?").bind(id).first();
  if(existing?.id===id)return redirect(statusUrl(id));
  return page("A booking hold already exists","<p>This time or email has a booking in progress. If you already started card setup, use the original browser tab. Otherwise, try again after the hold expires or choose another available time.</p>",409);
 }
 const customer=await stripe(config,"customers",{email:body.email,name:body.first+" "+body.last},"tt-client-customer-"+id);
 if(!/^cus_[A-Za-z0-9]+$/.test(customer.id||""))throw Error("Invalid customer reference");
 const origin=new URL(request.url).origin;
 const session=await stripe(config,"checkout/sessions",{
  mode:"setup",currency:"usd","allowed_payment_method_types[0]":"card","wallet_options[link][display]":"never",
  customer:customer.id,client_reference_id:id,"setup_intent_data[metadata][booking_id]":id,
  expires_at:String(Math.floor((now+45*60000)/1000)),
  success_url:origin+statusUrl(id),cancel_url:origin+statusUrl(id),
 },"tt-client-setup-"+id);
 const prefix=config.live?"cs_live_":"cs_test_";
 const target=new URL(session.url);
 if(!session.id?.startsWith(prefix)||!/^cs_(live|test)_[A-Za-z0-9]+$/.test(session.id)||target.protocol!=="https:"||target.hostname!=="checkout.stripe.com")
  throw Error("Invalid Stripe setup route");
 const saved=await config.db.prepare("UPDATE client_booking_requests SET stripe_customer=?,stripe_session=? WHERE id=? AND status='pending' AND stripe_session IS NULL").bind(customer.id,session.id,id).run();
 if(saved.meta?.changes!==1)throw Error("Booking request changed");
 return redirect(target.href);
}

async function verifiedSetup(config,row){
 if(!/^cs_(live|test)_[A-Za-z0-9]+$/.test(row.stripe_session||""))return null;
 const session=await stripe(config,"checkout/sessions/"+row.stripe_session);
 if(session.id!==row.stripe_session||session.mode!=="setup"||session.client_reference_id!==row.id
  ||session.customer!==row.stripe_customer)return null;
 if(session.status==="open"&&session.expires_at*1000>Date.now()){
  const target=URL.canParse(session.url)?new URL(session.url):null;
  if(target?.origin==="https://checkout.stripe.com"&&!target.username&&!target.password)return {resume:target.href};
 }
 if(session.status!=="complete"||!/^seti_[A-Za-z0-9]+$/.test(session.setup_intent||""))return null;
 const intent=await stripe(config,"setup_intents/"+session.setup_intent);
 if(intent.id!==session.setup_intent||intent.status!=="succeeded"||intent.customer!==row.stripe_customer
  ||intent.metadata?.booking_id!==row.id||!/^pm_[A-Za-z0-9]+$/.test(intent.payment_method||""))return null;
 const method=await stripe(config,"payment_methods/"+intent.payment_method);
 return method.id===intent.payment_method&&method.customer===row.stripe_customer&&method.type==="card"?{intent:intent.id}:null;
}

async function checkOrConfirm(config,id,confirm){
 const row=await config.db.prepare("SELECT b.*,r.verified_at AS released_at FROM client_booking_requests b LEFT JOIN client_booking_releases r ON r.booking_id=b.id WHERE b.id=?").bind(id).first();
 if(!row||!namedService(row.service_code))return page("Appointment not confirmed","<p>Start a new booking to select an appointment.</p>",404);
 if(row.released_at)return page("Appointment not confirmed","<p>This request was checked and the hold was released. Choose a new time to book an appointment.</p>",409);
 const service=services[row.service_code];
 const summary="<p>"+escape(service.name)+" · "+service.minutes+" minutes · "+money(service.cents)+"</p>"+
  (row.enhancement?"<p>"+escape(row.enhancement)+"</p>":"");
 if(row.status==="confirmed")return page("Appointment confirmed",summary+"<p>"+escape(date(row.start_time))+". Your confirmation will come from Calendly.</p><p>Charged at booking: $0.</p>");
 if(row.status!=="pending")return page("Appointment needs review","<p>Please contact The Tissue Theory to check this appointment before making another booking. No payment was collected.</p>",409);
 if(Date.now()>=row.hold_until)return page("Appointment hold expired","<p>Choose a new time. An appointment was not confirmed.</p>",409);
 const setupStatus=await verifiedSetup(config,row);
 if(setupStatus?.resume&&!confirm)return page("Finish card setup",summary+
  '<p>Your appointment is still on hold. Return to Stripe to finish saving your card.</p><p><a href="'+escape(setupStatus.resume)+'">Resume secure card setup</a></p>');
 const intent=setupStatus?.intent;
 if(!intent)return page("Appointment not confirmed","<p>Card setup has not been verified. An appointment was not booked.</p>",409);
 if(!confirm)return page("Card setup complete",summary+'<p>'+escape(date(row.start_time))+' · Due now: $0.</p><form method=post><input type=hidden name=id value="'+id+'"><input type=hidden name=action value=confirm><button>Confirm appointment</button></form>');
 const retryAt=await currentCalendlyCooldown(config.db);
 if(retryAt)return pausePage(retryAt);
 const {event,times}=await calendarAndTimes(config,row.service_code);
 if(!times.includes(row.start_time))return page("This time is no longer available","<p>No appointment was made. Choose a new time.</p>",409);
 const answers=questions(event,row,config.live);
 const lock=await config.db.prepare("UPDATE client_booking_requests SET status='submitting',stripe_setup=? WHERE id=? AND status='pending' AND hold_until>?").bind(intent,id,Date.now()).run();
 if(lock.meta?.changes!==1)return redirect(statusUrl(id));
 try{
  const result=await calendly(config,"invitees",{
   event_type:event.uri,start_time:row.start_time,invitee:{name:row.first_name+" "+row.last_name,email:row.email,timezone:"America/New_York"},
   location:{kind:"physical",location:config.venue},questions_and_answers:answers,
  });
  const invitee=result.resource;
  if(invitee?.status!=="active"||invitee.email!==row.email||!/^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+$/.test(invitee.event||"")
   ||typeof invitee.uri!=="string"||!invitee.uri.startsWith(invitee.event+"/invitees/"))throw Error("Calendar confirmation unclear");
  const saved=await config.db.prepare("UPDATE client_booking_requests SET status='confirmed',calendly_event=?,calendly_invitee=? WHERE id=? AND status='submitting'").bind(invitee.event,invitee.uri,id).run();
  if(saved.meta?.changes!==1)throw Error("Calendar record could not be saved");
 }catch{
  await config.db.prepare("UPDATE client_booking_requests SET status='review',hold_until=max(hold_until,?) WHERE id=? AND status='submitting'").bind(Date.now()+5*60000,id).run();
 }
 return redirect(statusUrl(id));
}

export async function onRequest({request,env}){
 const config=clientBookingConfig(request,env);
 if(!config)return page("Online booking is closed","<p>Please check back for appointment availability.</p>",404);
 if(!config.live&&!(await verifyOwner(request,env)).ok)return page("Private preview","<p>Owner sign-in is required.</p>",403);
 const url=new URL(request.url);
 try{
  await ensurePreviewBookingSchema(config);
  if(request.method==="GET"){
   const id=url.searchParams.get("booking"),service=url.searchParams.get("service");
   if(id)return validId(id)&&cookie(request)===id?await checkOrConfirm(config,id,false):page("Booking details unavailable","<p>Use the same browser to check your booking.</p>",404);
   const idFromCookie=cookie(request);
   if(validId(idFromCookie)){
    const existing=await config.db.prepare("SELECT id,status,hold_until FROM client_booking_requests WHERE id=?").bind(idFromCookie).first();
    if(existing?.id===idFromCookie){
     const activeHold=existing.status==="pending"&&existing.hold_until>Date.now();
     const returning=!service&&!url.searchParams.has("new");
     if(activeHold||returning)return redirect(statusUrl(idFromCookie));
    }
   }
   if(service)return namedService(service)?await renderTimes(config,service):page("Choose a session","<p>That session is unavailable.</p>",400);
   return chooseService();
  }
  if(request.method!=="POST")return page("Method unavailable","",405);
  if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Booking form unavailable","<p>Open a fresh booking form.</p>",403);
  const form=await request.formData(),id=form.get("id");
  if(!validId(id)||cookie(request)!==id)return page("Booking form expired","<p>Open a fresh booking form.</p>",403);
  return form.get("action")==="confirm"?await checkOrConfirm(config,id,true):await setup(request,config,id,form);
 }catch(error){return error.calendlyLimited?pausePage(error.retryAt):unavailable();}
}
