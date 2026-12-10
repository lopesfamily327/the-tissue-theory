// Internal test only. Explicit confirmation creates one technical calendar event; never charges.
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const id="34dd6eca-bef7-4e7f-a938-b8d16fa34802",uri="https://api.calendly.com/event_types/"+id;
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Internal live calendar | The Tissue Theory</title><style>*{box-sizing:border-box}body{background:#f7f2e8;color:#513d30;font:16px/1.5 Georgia,serif;margin:0}main{max-width:880px;margin:25px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px}header img{width:75px;mix-blend-mode:multiply}h1{font-weight:400;text-transform:uppercase;letter-spacing:.12em;font-size:28px}h2,h3{font-weight:400}.muted{color:#726759;font:13px/1.6 system-ui,sans-serif}section{background:#fffdf7;border:1px solid #c8b79c;padding:20px;margin:16px 0}.times{display:grid;grid-template-columns:repeat(auto-fit,minmax(106px,1fr));gap:9px}.choice{position:relative;cursor:pointer}.choice input{position:absolute;opacity:0;width:1px;height:1px}.choice span{display:block;text-align:center;border:1px solid #c8b79c;padding:10px}.choice input:checked+span{background:#e8ede3;border-color:#65765e;color:#40573b}.choice input:focus-visible+span{outline:2px solid #a85c45}button{border:0;background:#a85c45;color:white;padding:14px 20px;font:inherit;cursor:pointer}a{color:#874934}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><h1>The Tissue Theory</h1><p class="muted">Private technical test · Not a massage service</p></header>'+s+'<p class="muted">Technical test only. Confirming a test appointment creates a real calendar entry and may send an email to the business inbox. No payment or massage appointment.</p><a href="/brochure/">Return to website</a> · <a href="/api/booking-test">Simulated full-duration preview</a></main></body></html>',{status,headers:H});
const dateFmt=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"America/New_York"});
const timeFmt=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"});

// Display-only intended service selection; actual booking is always the 15-minute technical event.
const menus={signature:[60,100,"Signature Bodywork"],extended:[90,145,"Extended Signature Bodywork"]};
const additions=["Restorative Foot Massage","Head & Scalp Massage","Restorative Facial Massage","Assisted Stretching"];
function selection(base,enh){
 if(!Object.hasOwn(menus,base)||!["","0","1","2","3"].includes(enh))return null;
 const [minutes,price,name]=menus[base],plus=enh!=="";
 return {base,enh,minutes:minutes+(plus?15:0),price:price+(plus?25:0),name,extra:plus?additions[Number(enh)]:"None"};
}
const escapeText=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hidden=m=>'<input type="hidden" name="base" value="'+m.base+'"><input type="hidden" name="enhancement" value="'+m.enh+'">';
const summary=m=>'<section><div class="muted">Intended massage selection · demonstration only</div><h3>'+escapeText(m.name)+'</h3><p>'+m.minutes+' minutes · ({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const params0=new URL(request.url).searchParams;
 if(!params0.has("base")&&!params0.has("session_id")&&!params0.has("slot"))return page(selector());
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return page("Invalid configuration.",503);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Read-only request failed");return r.json();};
 try{
 const account=await get("users/me");if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")return page("Account verification failed.",503);
 const e=(await get("event_types/"+id)).resource;
 if(e?.uri!==uri||e.active!==true||e.secret!==true||e.duration!==15||e.is_paid!==false)return page("Internal test event is not in the required hidden, active, unpaid state.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection))return page("Unexpected availability response.",503);
 const slots=[...new Set(data.collection.filter(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&Date.parse(x.start_time)>=start.getTime()&&Date.parse(x.start_time)<end.getTime()).map(x=>new Date(x.start_time).toISOString()))].sort();
 const params=new URL(request.url).searchParams;
 const session=params.get("session_id");
 if(session){
 if(!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test session.",400);
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="internal-calendar-test"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Test authorization not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 if(si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!=="internal-calendar-test"||si.metadata?.slot!==s.metadata.slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||""))return page("Test authorization not verified.",409);
 const m=selection(s.metadata.demo_base,s.metadata.demo_enhancement==="none"?"":s.metadata.demo_enhancement);
 if(!m||si.metadata?.demo_base!==s.metadata.demo_base||si.metadata?.demo_enhancement!==s.metadata.demo_enhancement)return page("Test service selection not verified. Start a new test.",409);
 const stillAvailable=slots.includes(s.metadata.slot);
 const nonce=crypto.randomUUID();
 const form=stillAvailable?'<form method="post" action="/api/live-test-calendar"><input type="hidden" name="action" value="confirm"><input type="hidden" name="session" value="'+session+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="confirm_test" value="yes" required> Create a real 15-minute internal technical test calendar entry and send any standard confirmation to the business inbox. No massage or payment.</label></p><button>Confirm internal test appointment</button></form>':'<p>Choose a new time before booking.</p>';
 return new Response(page('<h2>Test card saved successfully.</h2>'+summary(m)+'<section><p>Stripe setup: succeeded</p><p>Calendar recheck: '+(stillAvailable?'Selected time still available':'Selected time unavailable or outside test window')+'</p><p>Due today: $0</p>'+ (stillAvailable?'<p>'+dateFmt.format(new Date(s.metadata.slot))+' · '+timeFmt.format(new Date(s.metadata.slot))+' Eastern</p>':'')+form+'</section><a href="/api/live-test-calendar">Return to test calendar</a>').body,{headers:{...H,"Set-Cookie":"__Host-tt-live-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});
 }
 const m=selection(params.get("base"),params.get("enhancement"));
 if(!m)return page("Choose a valid example session. <a href=\"/api/live-test-calendar\">Start again</a>",400);
 const choice=params.get("slot");
 if(choice){if(!slots.includes(choice))return page('<h2>Time unavailable</h2><p>Choose a fresh test time.</p><a href="/api/live-test-calendar">Refresh available times</a>',409);
 const nonce=crypto.randomUUID();
 return new Response(page('<h2>Test time verified</h2>'+summary(m)+'<section><h3>'+dateFmt.format(new Date(choice))+'</h3><p>'+timeFmt.format(new Date(choice))+' Eastern · 15-minute technical test</p><p>Calendly availability rechecked successfully. No appointment has been reserved.</p><form method="post">'+hidden(m)+'<input type="hidden" name="slot" value="'+choice+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="consent" value="yes" required> I authorize saving a fictional Stripe test card only. No payment or appointment is created.</label></p><button>Continue to secure test card setup</button></form></section><a href="/api/live-test-calendar">Choose another time</a>').body,{headers:{...H,"Set-Cookie":"__Host-tt-live-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});}
 const groups=new Map();for(const s of slots){const day=dateFmt.format(new Date(s));if(!groups.has(day))groups.set(day,[]);groups.get(day).push(s);}
 const cards=[...groups].map(([day,times])=>'<section><h3>'+day+'</h3><div class="times">'+times.map(s=>'<label class="choice"><input type="radio" name="slot" value="'+s+'" required><span>'+timeFmt.format(new Date(s))+'</span></label>').join("")+'</div></section>').join("");
 return page('<h2>Choose a live test time</h2>'+summary(m)+'<p>Actual Calendly availability for the hidden 15-minute technical event. All times Eastern.</p><p class="muted">'+slots.length+' available times returned · six-day future window</p>'+ (slots.length?'<form method="get">'+hidden(m)+cards+'<button>Verify selected test time</button></form>':'<p>No available times returned.</p>'));
 }catch{return page('<h2>Availability unavailable</h2><p>Live availability could not be retrieved. No simulated times are substituted.</p><a href="/api/live-test-calendar">Retry</a>',503);}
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
 const u=new URL(request.url);
 if(!u.hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const origin=request.headers.get("Origin");if((origin&&origin!=="null"&&origin!==u.origin)||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Invalid origin.",403);
 let stage="Form validation";
 try{
 const f=await request.formData(),slot=f.get("slot"),nonce=f.get("nonce");
 const cookie=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Host-tt-live-csrf="))?.split("=")[1];
 if(f.get("action")==="confirm"){
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("confirm_test")!=="yes")return page("Expired or missing confirmation.",403);
 return await confirmInternal(env,f.get("session"));
 }
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("consent")!=="yes"||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Invalid or expired test selection.",400);
 const m=selection(f.get("base"),f.get("enhancement"));
 if(!m)return page("Invalid example session.",400);
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok){const e=new Error("Calendar request failed");e.safe="HTTP "+r.status;throw e;}return r.json();};
 stage="Calendly account";const account=await get("users/me");stage="Calendly event";const event=(await get("event_types/"+id)).resource;
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||event?.uri!==uri||event.active!==true||event.secret!==true||event.duration!==15||event.is_paid!==false)return page("Internal test event configuration changed.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 stage="Calendly availability";const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Time unavailable. Choose another test time.",409);
 stage="Stripe customer";const c=await stripe(env,"customers",{email:"sandbox@example.com",name:"Internal technical test"},"tt-live-customer-"+nonce);
 stage="Stripe checkout session";const s=await stripe(env,"checkout/sessions",{mode:"setup",currency:"usd","allowed_payment_method_types[0]":"card",customer:c.id,"metadata[purpose]":"internal-calendar-test","metadata[slot]":slot,"metadata[demo_base]":m.base,"metadata[demo_enhancement]":m.enh===""?"none":m.enh,"setup_intent_data[metadata][demo_base]":m.base,"setup_intent_data[metadata][demo_enhancement]":m.enh===""?"none":m.enh,"setup_intent_data[metadata][purpose]":"internal-calendar-test","setup_intent_data[metadata][slot]":slot,success_url:u.origin+u.pathname+"?session_id={CHECKOUT_SESSION_ID}",cancel_url:u.origin+u.pathname},"tt-live-setup-"+nonce);
 stage="Checkout redirect";const target=new URL(s.url);if(target.protocol!=="https:"||target.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout host");
 return new Response(null,{status:303,headers:{Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 }catch(e){return page("<h2>Test card setup diagnostic</h2><p>Failed at: "+stage+"</p><p>"+(e.safe||"No additional safe error details")+"</p><p>No appointment or payment created.</p><a href=\"/api/live-test-calendar\">Retry test</a>",503);}
}
async function confirmInternal(env,session){
 const email="thetissuetheory@gmail.com";
 if(typeof session!=="string"||!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test reference.",400);
 let stage="Stripe verification";
 try{
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="internal-calendar-test"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Card setup not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 const slot=s.metadata.slot;
 const m=selection(s.metadata.demo_base,s.metadata.demo_enhancement==="none"?"":s.metadata.demo_enhancement);
 if(!m||si.metadata?.demo_base!==s.metadata.demo_base||si.metadata?.demo_enhancement!==s.metadata.demo_enhancement)return page("Test service selection not verified.",409);
 if(si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!=="internal-calendar-test"||si.metadata?.slot!==slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||"")||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Card setup not verified.",409);
 stage="Test ledger";
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS internal_booking_tests (setup_id TEXT PRIMARY KEY, slot TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('submitting','confirmed','needs_review')), event_uri TEXT, invitee_uri TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 const prior=await env.DB.prepare("SELECT status FROM internal_booking_tests WHERE setup_id=? OR slot=?").bind(si.id,slot).first();
 if(prior)return page(prior.status==="confirmed"?"This internal test appointment was already recorded. No duplicate created.":"An earlier booking attempt exists. Check Calendly before retrying; no duplicate submitted.",409);
 stage="Calendly verification";
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async p=>{const r=await fetch("https://api.calendly.com/"+p,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Calendly read failed");return r.json();};
 const account=await get("users/me"),e=(await get("event_types/"+id)).resource;
 const location="Internal technical test only — no physical appointment";
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||e?.uri!==uri||e.active!==true||e.secret!==true||e.duration!==15||e.is_paid!==false||!e.locations?.some(x=>x.kind==="physical"&&x.location===location)||e.custom_questions?.some(x=>x.enabled&&x.required))return page("Internal event settings changed. Booking blocked.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Selected time unavailable. No appointment created.",409);
 stage="Duplicate prevention";
 const lock=await env.DB.prepare("INSERT OR IGNORE INTO internal_booking_tests(setup_id,slot,status) VALUES(?,?,'submitting')").bind(si.id,slot).run();
 if(lock.meta?.changes!==1)return page("Test already attempted. No duplicate submitted.",409);
 stage="Calendly booking";
 try{
 const r=await fetch("https://api.calendly.com/invitees",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({event_type:uri,start_time:slot,invitee:{name:"Internal Technical Test",email,timezone:"America/New_York"},location:{kind:"physical",location}})});
 if(r.status!==201){await env.DB.prepare("UPDATE internal_booking_tests SET status='needs_review' WHERE setup_id=?").bind(si.id).run();return page("Calendly returned HTTP "+r.status+". Check Calendly before retrying; duplicate protection is active.",503);}
 const x=(await r.json()).resource;
 if(x?.status!=="active"||x.email!==email||!/^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+$/.test(x.event||"")||typeof x.uri!=="string"||!x.uri.startsWith(x.event+"/invitees/"))throw Error("Unexpected confirmation");
 await env.DB.prepare("UPDATE internal_booking_tests SET status='confirmed',event_uri=?,invitee_uri=? WHERE setup_id=? AND status='submitting'").bind(x.event,x.uri,si.id).run();
 return page('<h2>Internal test appointment confirmed.</h2>'+summary(m)+'<section><h3>'+dateFmt.format(new Date(slot))+'</h3><p>'+timeFmt.format(new Date(slot))+' Eastern · 15 minutes</p><p>Stripe test card: verified</p><p>Calendly appointment: created</p><p>Test ledger: recorded</p><p>Confirmation destination: business inbox</p><p>Amount charged: $0</p></section><p>Check your Calendly calendar and business inbox. This is not a massage appointment.</p>');
 }catch{await env.DB.prepare("UPDATE internal_booking_tests SET status='needs_review' WHERE setup_id=? AND status='submitting'").bind(si.id).run();return page("Booking result uncertain. Check Calendly before retrying. No duplicate request will be submitted for this slot.",503);}
 }catch{return page("Internal test stopped at: "+stage+". Check Calendly before retrying if a booking was attempted.",503);}
}
+m.price+'.00</p><p>Enhancement: '+escapeText(m.extra)+'</p><p><strong>Due today: $0.00</strong></p><p class="muted">The live calendar below represents a separate 15-minute internal technical event, not availability for the selected massage duration.</p></section>';
const selector=()=>'<h2>Choose your session</h2><p>Your body determines the approach. You simply choose the time.</p><form method="get"><section><h3>Session duration</h3><div class="times">'+Object.entries(menus).map(([key,v])=>'<label class="choice"><input type="radio" name="base" value="'+key+'" '+(key==="signature"?"checked":"")+' required><span>'+v[0]+' minutes · ({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return page("Invalid configuration.",503);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Read-only request failed");return r.json();};
 try{
 const account=await get("users/me");if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")return page("Account verification failed.",503);
 const e=(await get("event_types/"+id)).resource;
 if(e?.uri!==uri||e.active!==true||e.secret!==true||e.duration!==15||e.is_paid!==false)return page("Internal test event is not in the required hidden, active, unpaid state.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection))return page("Unexpected availability response.",503);
 const slots=[...new Set(data.collection.filter(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&Date.parse(x.start_time)>=start.getTime()&&Date.parse(x.start_time)<end.getTime()).map(x=>new Date(x.start_time).toISOString()))].sort();
 const params=new URL(request.url).searchParams;
 const session=params.get("session_id");
 if(session){
 if(!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test session.",400);
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="internal-calendar-test"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Test authorization not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 if(si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!=="internal-calendar-test"||si.metadata?.slot!==s.metadata.slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||""))return page("Test authorization not verified.",409);
 const stillAvailable=slots.includes(s.metadata.slot);
 const nonce=crypto.randomUUID();
 const form=stillAvailable?'<form method="post" action="/api/live-test-calendar"><input type="hidden" name="action" value="confirm"><input type="hidden" name="session" value="'+session+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="confirm_test" value="yes" required> Create a real 15-minute internal technical test calendar entry and send any standard confirmation to the business inbox. No massage or payment.</label></p><button>Confirm internal test appointment</button></form>':'<p>Choose a new time before booking.</p>';
 return new Response(page('<h2>Test card saved successfully.</h2><section><p>Stripe setup: succeeded</p><p>Calendar recheck: '+(stillAvailable?'Selected time still available':'Selected time unavailable or outside test window')+'</p><p>Due today: $0</p>'+ (stillAvailable?'<p>'+dateFmt.format(new Date(s.metadata.slot))+' · '+timeFmt.format(new Date(s.metadata.slot))+' Eastern</p>':'')+form+'</section><a href="/api/live-test-calendar">Return to test calendar</a>').body,{headers:{...H,"Set-Cookie":"__Host-tt-live-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});
 }
 const choice=params.get("slot");
 if(choice){if(!slots.includes(choice))return page('<h2>Time unavailable</h2><p>Choose a fresh test time.</p><a href="/api/live-test-calendar">Refresh available times</a>',409);
 const nonce=crypto.randomUUID();
 return new Response(page('<h2>Test time verified</h2><section><h3>'+dateFmt.format(new Date(choice))+'</h3><p>'+timeFmt.format(new Date(choice))+' Eastern · 15-minute technical test</p><p>Calendly availability rechecked successfully. No appointment has been reserved.</p><form method="post"><input type="hidden" name="slot" value="'+choice+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="consent" value="yes" required> I authorize saving a fictional Stripe test card only. No payment or appointment is created.</label></p><button>Continue to secure test card setup</button></form></section><a href="/api/live-test-calendar">Choose another time</a>').body,{headers:{...H,"Set-Cookie":"__Host-tt-live-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});}
 const groups=new Map();for(const s of slots){const day=dateFmt.format(new Date(s));if(!groups.has(day))groups.set(day,[]);groups.get(day).push(s);}
 const cards=[...groups].map(([day,times])=>'<section><h3>'+day+'</h3><div class="times">'+times.map(s=>'<label class="choice"><input type="radio" name="slot" value="'+s+'" required><span>'+timeFmt.format(new Date(s))+'</span></label>').join("")+'</div></section>').join("");
 return page('<h2>Choose a live test time</h2><p>Actual Calendly availability for the hidden 15-minute technical event. All times Eastern.</p><p class="muted">'+slots.length+' available times returned · six-day future window</p>'+ (slots.length?'<form method="get">'+cards+'<button>Verify selected test time</button></form>':'<p>No available times returned.</p>'));
 }catch{return page('<h2>Availability unavailable</h2><p>Live availability could not be retrieved. No simulated times are substituted.</p><a href="/api/live-test-calendar">Retry</a>',503);}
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
 const u=new URL(request.url);
 if(!u.hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const origin=request.headers.get("Origin");if((origin&&origin!=="null"&&origin!==u.origin)||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Invalid origin.",403);
 let stage="Form validation";
 try{
 const f=await request.formData(),slot=f.get("slot"),nonce=f.get("nonce");
 const cookie=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Host-tt-live-csrf="))?.split("=")[1];
 if(f.get("action")==="confirm"){
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("confirm_test")!=="yes")return page("Expired or missing confirmation.",403);
 return await confirmInternal(env,f.get("session"));
 }
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("consent")!=="yes"||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Invalid or expired test selection.",400);
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok){const e=new Error("Calendar request failed");e.safe="HTTP "+r.status;throw e;}return r.json();};
 stage="Calendly account";const account=await get("users/me");stage="Calendly event";const event=(await get("event_types/"+id)).resource;
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||event?.uri!==uri||event.active!==true||event.secret!==true||event.duration!==15||event.is_paid!==false)return page("Internal test event configuration changed.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 stage="Calendly availability";const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Time unavailable. Choose another test time.",409);
 stage="Stripe customer";const c=await stripe(env,"customers",{email:"sandbox@example.com",name:"Internal technical test"},"tt-live-customer-"+nonce);
 stage="Stripe checkout session";const s=await stripe(env,"checkout/sessions",{mode:"setup",currency:"usd","allowed_payment_method_types[0]":"card",customer:c.id,"metadata[purpose]":"internal-calendar-test","metadata[slot]":slot,"setup_intent_data[metadata][purpose]":"internal-calendar-test","setup_intent_data[metadata][slot]":slot,success_url:u.origin+u.pathname+"?session_id={CHECKOUT_SESSION_ID}",cancel_url:u.origin+u.pathname},"tt-live-setup-"+nonce);
 stage="Checkout redirect";const target=new URL(s.url);if(target.protocol!=="https:"||target.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout host");
 return new Response(null,{status:303,headers:{Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 }catch(e){return page("<h2>Test card setup diagnostic</h2><p>Failed at: "+stage+"</p><p>"+(e.safe||"No additional safe error details")+"</p><p>No appointment or payment created.</p><a href=\"/api/live-test-calendar\">Retry test</a>",503);}
}
async function confirmInternal(env,session){
 const email="thetissuetheory@gmail.com";
 if(typeof session!=="string"||!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test reference.",400);
 let stage="Stripe verification";
 try{
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="internal-calendar-test"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Card setup not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 const slot=s.metadata.slot;
 if(si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!=="internal-calendar-test"||si.metadata?.slot!==slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||"")||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Card setup not verified.",409);
 stage="Test ledger";
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS internal_booking_tests (setup_id TEXT PRIMARY KEY, slot TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('submitting','confirmed','needs_review')), event_uri TEXT, invitee_uri TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 const prior=await env.DB.prepare("SELECT status FROM internal_booking_tests WHERE setup_id=? OR slot=?").bind(si.id,slot).first();
 if(prior)return page(prior.status==="confirmed"?"This internal test appointment was already recorded. No duplicate created.":"An earlier booking attempt exists. Check Calendly before retrying; no duplicate submitted.",409);
 stage="Calendly verification";
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async p=>{const r=await fetch("https://api.calendly.com/"+p,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Calendly read failed");return r.json();};
 const account=await get("users/me"),e=(await get("event_types/"+id)).resource;
 const location="Internal technical test only — no physical appointment";
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||e?.uri!==uri||e.active!==true||e.secret!==true||e.duration!==15||e.is_paid!==false||!e.locations?.some(x=>x.kind==="physical"&&x.location===location)||e.custom_questions?.some(x=>x.enabled&&x.required))return page("Internal event settings changed. Booking blocked.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Selected time unavailable. No appointment created.",409);
 stage="Duplicate prevention";
 const lock=await env.DB.prepare("INSERT OR IGNORE INTO internal_booking_tests(setup_id,slot,status) VALUES(?,?,'submitting')").bind(si.id,slot).run();
 if(lock.meta?.changes!==1)return page("Test already attempted. No duplicate submitted.",409);
 stage="Calendly booking";
 try{
 const r=await fetch("https://api.calendly.com/invitees",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({event_type:uri,start_time:slot,invitee:{name:"Internal Technical Test",email,timezone:"America/New_York"},location:{kind:"physical",location}})});
 if(r.status!==201){await env.DB.prepare("UPDATE internal_booking_tests SET status='needs_review' WHERE setup_id=?").bind(si.id).run();return page("Calendly returned HTTP "+r.status+". Check Calendly before retrying; duplicate protection is active.",503);}
 const x=(await r.json()).resource;
 if(x?.status!=="active"||x.email!==email||!/^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+$/.test(x.event||"")||typeof x.uri!=="string"||!x.uri.startsWith(x.event+"/invitees/"))throw Error("Unexpected confirmation");
 await env.DB.prepare("UPDATE internal_booking_tests SET status='confirmed',event_uri=?,invitee_uri=? WHERE setup_id=? AND status='submitting'").bind(x.event,x.uri,si.id).run();
 return page('<h2>Internal test appointment confirmed.</h2><section><h3>'+dateFmt.format(new Date(slot))+'</h3><p>'+timeFmt.format(new Date(slot))+' Eastern · 15 minutes</p><p>Stripe test card: verified</p><p>Calendly appointment: created</p><p>Test ledger: recorded</p><p>Confirmation destination: business inbox</p><p>Amount charged: $0</p></section><p>Check your Calendly calendar and business inbox. This is not a massage appointment.</p>');
 }catch{await env.DB.prepare("UPDATE internal_booking_tests SET status='needs_review' WHERE setup_id=? AND status='submitting'").bind(si.id).run();return page("Booking result uncertain. Check Calendly before retrying. No duplicate request will be submitted for this slot.",503);}
 }catch{return page("Internal test stopped at: "+stage+". Check Calendly before retrying if a booking was attempted.",503);}
}
+v[1]+'<br><small>'+v[2]+'</small></span></label>').join("")+'</div></section><section><h3>Optional enhancement · 15 minutes / $25</h3><div class="times"><label class="choice"><input type="radio" name="enhancement" value="" checked><span>No enhancement</span></label>'+additions.map((name,i)=>'<label class="choice"><input type="radio" name="enhancement" value="'+i+'"><span>'+escapeText(name)+'</span></label>').join("")+'</div></section><button>View live technical test times</button></form>';

export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return page("Invalid configuration.",503);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Read-only request failed");return r.json();};
 try{
 const account=await get("users/me");if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")return page("Account verification failed.",503);
 const e=(await get("event_types/"+id)).resource;
 if(e?.uri!==uri||e.active!==true||e.secret!==true||e.duration!==15||e.is_paid!==false)return page("Internal test event is not in the required hidden, active, unpaid state.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection))return page("Unexpected availability response.",503);
 const slots=[...new Set(data.collection.filter(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&Date.parse(x.start_time)>=start.getTime()&&Date.parse(x.start_time)<end.getTime()).map(x=>new Date(x.start_time).toISOString()))].sort();
 const params=new URL(request.url).searchParams;
 const session=params.get("session_id");
 if(session){
 if(!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test session.",400);
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="internal-calendar-test"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Test authorization not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 if(si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!=="internal-calendar-test"||si.metadata?.slot!==s.metadata.slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||""))return page("Test authorization not verified.",409);
 const stillAvailable=slots.includes(s.metadata.slot);
 const nonce=crypto.randomUUID();
 const form=stillAvailable?'<form method="post" action="/api/live-test-calendar"><input type="hidden" name="action" value="confirm"><input type="hidden" name="session" value="'+session+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="confirm_test" value="yes" required> Create a real 15-minute internal technical test calendar entry and send any standard confirmation to the business inbox. No massage or payment.</label></p><button>Confirm internal test appointment</button></form>':'<p>Choose a new time before booking.</p>';
 return new Response(page('<h2>Test card saved successfully.</h2><section><p>Stripe setup: succeeded</p><p>Calendar recheck: '+(stillAvailable?'Selected time still available':'Selected time unavailable or outside test window')+'</p><p>Due today: $0</p>'+ (stillAvailable?'<p>'+dateFmt.format(new Date(s.metadata.slot))+' · '+timeFmt.format(new Date(s.metadata.slot))+' Eastern</p>':'')+form+'</section><a href="/api/live-test-calendar">Return to test calendar</a>').body,{headers:{...H,"Set-Cookie":"__Host-tt-live-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});
 }
 const choice=params.get("slot");
 if(choice){if(!slots.includes(choice))return page('<h2>Time unavailable</h2><p>Choose a fresh test time.</p><a href="/api/live-test-calendar">Refresh available times</a>',409);
 const nonce=crypto.randomUUID();
 return new Response(page('<h2>Test time verified</h2><section><h3>'+dateFmt.format(new Date(choice))+'</h3><p>'+timeFmt.format(new Date(choice))+' Eastern · 15-minute technical test</p><p>Calendly availability rechecked successfully. No appointment has been reserved.</p><form method="post"><input type="hidden" name="slot" value="'+choice+'"><input type="hidden" name="nonce" value="'+nonce+'"><p><label><input type="checkbox" name="consent" value="yes" required> I authorize saving a fictional Stripe test card only. No payment or appointment is created.</label></p><button>Continue to secure test card setup</button></form></section><a href="/api/live-test-calendar">Choose another time</a>').body,{headers:{...H,"Set-Cookie":"__Host-tt-live-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"}});}
 const groups=new Map();for(const s of slots){const day=dateFmt.format(new Date(s));if(!groups.has(day))groups.set(day,[]);groups.get(day).push(s);}
 const cards=[...groups].map(([day,times])=>'<section><h3>'+day+'</h3><div class="times">'+times.map(s=>'<label class="choice"><input type="radio" name="slot" value="'+s+'" required><span>'+timeFmt.format(new Date(s))+'</span></label>').join("")+'</div></section>').join("");
 return page('<h2>Choose a live test time</h2><p>Actual Calendly availability for the hidden 15-minute technical event. All times Eastern.</p><p class="muted">'+slots.length+' available times returned · six-day future window</p>'+ (slots.length?'<form method="get">'+cards+'<button>Verify selected test time</button></form>':'<p>No available times returned.</p>'));
 }catch{return page('<h2>Availability unavailable</h2><p>Live availability could not be retrieved. No simulated times are substituted.</p><a href="/api/live-test-calendar">Retry</a>',503);}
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
 const u=new URL(request.url);
 if(!u.hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN||!request.headers.get("Cf-Access-Jwt-Assertion"))return page("Private preview sign-in required.",403);
 const origin=request.headers.get("Origin");if((origin&&origin!=="null"&&origin!==u.origin)||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Invalid origin.",403);
 let stage="Form validation";
 try{
 const f=await request.formData(),slot=f.get("slot"),nonce=f.get("nonce");
 const cookie=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Host-tt-live-csrf="))?.split("=")[1];
 if(f.get("action")==="confirm"){
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("confirm_test")!=="yes")return page("Expired or missing confirmation.",403);
 return await confirmInternal(env,f.get("session"));
 }
 if(!/^[0-9a-f-]{36}$/.test(nonce||"")||nonce!==cookie||f.get("consent")!=="yes"||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Invalid or expired test selection.",400);
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok){const e=new Error("Calendar request failed");e.safe="HTTP "+r.status;throw e;}return r.json();};
 stage="Calendly account";const account=await get("users/me");stage="Calendly event";const event=(await get("event_types/"+id)).resource;
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||event?.uri!==uri||event.active!==true||event.secret!==true||event.duration!==15||event.is_paid!==false)return page("Internal test event configuration changed.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 stage="Calendly availability";const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Time unavailable. Choose another test time.",409);
 stage="Stripe customer";const c=await stripe(env,"customers",{email:"sandbox@example.com",name:"Internal technical test"},"tt-live-customer-"+nonce);
 stage="Stripe checkout session";const s=await stripe(env,"checkout/sessions",{mode:"setup",currency:"usd","allowed_payment_method_types[0]":"card",customer:c.id,"metadata[purpose]":"internal-calendar-test","metadata[slot]":slot,"setup_intent_data[metadata][purpose]":"internal-calendar-test","setup_intent_data[metadata][slot]":slot,success_url:u.origin+u.pathname+"?session_id={CHECKOUT_SESSION_ID}",cancel_url:u.origin+u.pathname},"tt-live-setup-"+nonce);
 stage="Checkout redirect";const target=new URL(s.url);if(target.protocol!=="https:"||target.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout host");
 return new Response(null,{status:303,headers:{Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 }catch(e){return page("<h2>Test card setup diagnostic</h2><p>Failed at: "+stage+"</p><p>"+(e.safe||"No additional safe error details")+"</p><p>No appointment or payment created.</p><a href=\"/api/live-test-calendar\">Retry test</a>",503);}
}
async function confirmInternal(env,session){
 const email="thetissuetheory@gmail.com";
 if(typeof session!=="string"||!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test reference.",400);
 let stage="Stripe verification";
 try{
 const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="internal-calendar-test"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Card setup not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 const slot=s.metadata.slot;
 if(si.status!=="succeeded"||si.customer!==s.customer||si.metadata?.purpose!=="internal-calendar-test"||si.metadata?.slot!==slot||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||"")||typeof slot!=="string"||!Number.isFinite(Date.parse(slot))||new Date(slot).toISOString()!==slot)return page("Card setup not verified.",409);
 stage="Test ledger";
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS internal_booking_tests (setup_id TEXT PRIMARY KEY, slot TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK(status IN ('submitting','confirmed','needs_review')), event_uri TEXT, invitee_uri TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 const prior=await env.DB.prepare("SELECT status FROM internal_booking_tests WHERE setup_id=? OR slot=?").bind(si.id,slot).first();
 if(prior)return page(prior.status==="confirmed"?"This internal test appointment was already recorded. No duplicate created.":"An earlier booking attempt exists. Check Calendly before retrying; no duplicate submitted.",409);
 stage="Calendly verification";
 const token=env.CALENDLY_API_TOKEN.trim();
 const get=async p=>{const r=await fetch("https://api.calendly.com/"+p,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Calendly read failed");return r.json();};
 const account=await get("users/me"),e=(await get("event_types/"+id)).resource;
 const location="Internal technical test only — no physical appointment";
 if(account.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"||e?.uri!==uri||e.active!==true||e.secret!==true||e.duration!==15||e.is_paid!==false||!e.locations?.some(x=>x.kind==="physical"&&x.location===location)||e.custom_questions?.some(x=>x.enabled&&x.required))return page("Internal event settings changed. Booking blocked.",409);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 if(Date.parse(slot)<start.getTime()||Date.parse(slot)>=end.getTime())return page("Choose a fresh test time.",409);
 const data=await get("event_type_available_times?"+new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()}));
 if(!Array.isArray(data.collection)||!data.collection.some(x=>x.status==="available"&&Number.isFinite(Date.parse(x.start_time))&&new Date(x.start_time).toISOString()===slot))return page("Selected time unavailable. No appointment created.",409);
 stage="Duplicate prevention";
 const lock=await env.DB.prepare("INSERT OR IGNORE INTO internal_booking_tests(setup_id,slot,status) VALUES(?,?,'submitting')").bind(si.id,slot).run();
 if(lock.meta?.changes!==1)return page("Test already attempted. No duplicate submitted.",409);
 stage="Calendly booking";
 try{
 const r=await fetch("https://api.calendly.com/invitees",{method:"POST",redirect:"manual",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({event_type:uri,start_time:slot,invitee:{name:"Internal Technical Test",email,timezone:"America/New_York"},location:{kind:"physical",location}})});
 if(r.status!==201){await env.DB.prepare("UPDATE internal_booking_tests SET status='needs_review' WHERE setup_id=?").bind(si.id).run();return page("Calendly returned HTTP "+r.status+". Check Calendly before retrying; duplicate protection is active.",503);}
 const x=(await r.json()).resource;
 if(x?.status!=="active"||x.email!==email||!/^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+$/.test(x.event||"")||typeof x.uri!=="string"||!x.uri.startsWith(x.event+"/invitees/"))throw Error("Unexpected confirmation");
 await env.DB.prepare("UPDATE internal_booking_tests SET status='confirmed',event_uri=?,invitee_uri=? WHERE setup_id=? AND status='submitting'").bind(x.event,x.uri,si.id).run();
 return page('<h2>Internal test appointment confirmed.</h2><section><h3>'+dateFmt.format(new Date(slot))+'</h3><p>'+timeFmt.format(new Date(slot))+' Eastern · 15 minutes</p><p>Stripe test card: verified</p><p>Calendly appointment: created</p><p>Test ledger: recorded</p><p>Confirmation destination: business inbox</p><p>Amount charged: $0</p></section><p>Check your Calendly calendar and business inbox. This is not a massage appointment.</p>');
 }catch{await env.DB.prepare("UPDATE internal_booking_tests SET status='needs_review' WHERE setup_id=? AND status='submitting'").bind(si.id).run();return page("Booking result uncertain. Check Calendly before retrying. No duplicate request will be submitted for this slot.",503);}
 }catch{return page("Internal test stopped at: "+stage+". Check Calendly before retrying if a booking was attempted.",503);}
}
