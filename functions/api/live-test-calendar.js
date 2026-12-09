// Read-only live test slot picker. Test card setup only. No appointment or charge.
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const id="34dd6eca-bef7-4e7f-a938-b8d16fa34802",uri="https://api.calendly.com/event_types/"+id;
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Internal live calendar | The Tissue Theory</title><style>*{box-sizing:border-box}body{background:#f7f2e8;color:#513d30;font:16px/1.5 Georgia,serif;margin:0}main{max-width:880px;margin:25px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px}header img{width:75px;mix-blend-mode:multiply}h1{font-weight:400;text-transform:uppercase;letter-spacing:.12em;font-size:28px}h2,h3{font-weight:400}.muted{color:#726759;font:13px/1.6 system-ui,sans-serif}section{background:#fffdf7;border:1px solid #c8b79c;padding:20px;margin:16px 0}.times{display:grid;grid-template-columns:repeat(auto-fit,minmax(106px,1fr));gap:9px}.choice{position:relative;cursor:pointer}.choice input{position:absolute;opacity:0;width:1px;height:1px}.choice span{display:block;text-align:center;border:1px solid #c8b79c;padding:10px}.choice input:checked+span{background:#e8ede3;border-color:#65765e;color:#40573b}.choice input:focus-visible+span{outline:2px solid #a85c45}button{border:0;background:#a85c45;color:white;padding:14px 20px;font:inherit;cursor:pointer}a{color:#874934}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><h1>The Tissue Theory</h1><p class="muted">Private technical test · Not a massage service</p></header>'+s+'<p class="muted">No appointment or payment is created. Only fictional Stripe test cards may be used.</p><a href="/api/booking-test">Return to simulated booking preview</a></main></body></html>',{status,headers:H});
const dateFmt=new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:"America/New_York"});
const timeFmt=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/New_York"});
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
 return page('<h2>Test card saved successfully.</h2><section><p>Stripe setup: succeeded</p><p>Calendar recheck: '+(stillAvailable?'Selected time still available':'Selected time unavailable or outside test window')+'</p><p>Due today: $0</p><p>Appointment creation remains disabled.</p></section><a href="/api/live-test-calendar">Return to test calendar</a>');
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