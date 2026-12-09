// Private preview diagnostic only; no real appointment or payment creation.
const H={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; img-src 'self'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const page=(body,status=200,extra={})=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reserve your time | The Tissue Theory</title><style>*{box-sizing:border-box}body{background:#f7f2e8;color:#513d30;font:16px Georgia,serif;margin:0;line-height:1.6}main{max-width:1040px;margin:36px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px 0 30px}header img{width:86px;height:86px;object-fit:contain;mix-blend-mode:multiply}h1{font-weight:400;letter-spacing:.13em;text-transform:uppercase;font-size:clamp(23px,4vw,38px);margin:8px 0}h2{font-weight:400;font-size:30px;margin:0 0 8px}h3{font-weight:400;font-size:22px;margin:0 0 12px}p{margin:8px 0 16px}.eyebrow{font:11px system-ui,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#73624f}.intro{text-align:center;padding:30px 0 12px}.layout{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:28px;align-items:start}section,aside{background:#fffdf7;border:1px solid #c8b79c;padding:24px;margin:0 0 18px}aside{position:sticky;top:20px}.choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.choice{display:block;position:relative;cursor:pointer}.choice input{position:absolute;opacity:0;width:1px;height:1px}.choice span{display:block;border:1px solid #c8b79c;padding:16px;height:100%;min-height:64px;background:#fffdf7}.choice input:checked+span{border:2px solid #65765e;background:#e8ede3;padding:15px}.choice input:focus-visible+span{outline:3px solid #a85c45;outline-offset:3px}.choice strong{display:block;font-size:18px;font-weight:normal}.choice small{display:block;color:#726759;font:13px/1.5 system-ui,sans-serif}.times{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;text-align:center}.times .choice span{min-height:0}.line{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e0d5c5;padding:12px 0}.due{font-size:24px}.muted{color:#726759;font:13px/1.6 system-ui,sans-serif}.consent{display:flex;gap:10px;align-items:flex-start;font:13px/1.6 system-ui,sans-serif;margin-top:16px}.consent input{accent-color:#65765e;margin-top:5px;flex-shrink:0}button{background:#a85c45;color:#fff;padding:15px;border:0;font:16px Georgia,serif;cursor:pointer;width:100%;margin-top:18px}button:hover{background:#874934}a{color:#874934}footer{text-align:center;margin:24px 0;color:#726759;font:12px system-ui,sans-serif}@media(max-width:720px){main{padding:15px;margin:10px auto}.layout{grid-template-columns:1fr}aside{position:static}section,aside{padding:16px}.choices{gap:8px}.choice span{padding:12px}.choice input:checked+span{padding:11px}}</style></head><body><main><header><img src="/assets/logo.webp" alt="The Tissue Theory emblem"><h1>The Tissue Theory</h1><div class="eyebrow">Stafford, Virginia · Massage &amp; Bodywork</div></header>'+body+'<footer>Private development preview · Fictional data only · No real appointments or charges</footer></main></body></html>',{status,headers:{...H,...extra}});
const allowed=({request,env})=>env.STRIPE_SECRET_KEY?.startsWith("sk_test_")&&env.DB&&new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev");
async function stripe(env,path,params,key){
 const headers={Authorization:"Bearer "+env.STRIPE_SECRET_KEY};
 if(params){headers["Content-Type"]="application/x-www-form-urlencoded";headers["Idempotency-Key"]=key;}
 const r=await fetch("https://api.stripe.com/v1/"+path,{method:params?"POST":"GET",headers,body:params?new URLSearchParams(params):undefined});
 const data=await r.json();if(!r.ok){const e=new Error("Stripe test request failed");e.safeCode=[r.status,data.error?.type,data.error?.code,data.error?.param].filter(x=>typeof x==="number"||(typeof x==="string"&&/^[a-zA-Z0-9_\[\].-]{1,100}$/.test(x))).join(" / ");throw e;}if(data.livemode!==false)throw Error("Unexpected Stripe mode");return data;
}
const services={signature:['Signature Bodywork',10000,60],signature_plus:['Signature Bodywork + Enhancement',12500,75],extended:['Extended Signature Bodywork',14500,90],extended_plus:['Extended Bodywork + Enhancement',17000,105]};
const enhancements=['Restorative Foot Massage','Head & Scalp Massage','Restorative Facial Massage','Assisted Stretching'];
const slots=['09:00','10:30','13:00'];
const uuid=s=>/^[0-9a-f-]{36}$/.test(s||"");
export async function onRequestGet(ctx){
 if(!allowed(ctx))return page("Unavailable",404);
 const {request,env}=ctx; const u=new URL(request.url);
 const id=u.searchParams.get("id"),sid=u.searchParams.get("session_id");
 if(!id&&!sid){
 const token=crypto.randomUUID();
 const radio=(name,value,title,sub,checked=false)=>'<label class="choice"><input type="radio" name="'+name+'" value="'+value+'" required '+(checked?'checked':'')+'><span><strong>'+title+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</span></label>';
 const desc=['Focused care for tired feet.','Restful attention to the head and scalp.','Gentle, restorative facial massage.','Guided movement and mobility.'];
 return page('<div class="intro"><div class="eyebrow">Reserve your time</div><h2>Care for the body you live in.</h2><p>Your body determines the approach. You simply choose the time.</p></div><form method="post"><input type="hidden" name="id" value="'+token+'"><div class="layout"><div><section><div class="eyebrow">01 / Your session</div><h3>Choose your time</h3><div class="choices">'+radio('base','signature','60 minutes','$100 · Signature Bodywork',true)+radio('base','extended','90 minutes','$145 · Extended Signature Bodywork')+'</div></section><section><div class="eyebrow">02 / Optional enhancement</div><h3>Make it your own</h3><p class="muted">One enhancement adds 15 minutes and $25.</p><div class="choices">'+radio('enhancement','','No enhancement','Keep your original session',true)+enhancements.map((x,i)=>radio('enhancement',String(i),x.replace("&","&amp;"),desc[i])).join('')+'</div></section><section><div class="eyebrow">03 / Appointment time</div><h3>Find a moment for yourself</h3><p>Monday, January 7, 2030</p><p class="muted">Example date and times only · Eastern time · not live availability</p><div class="times">'+slots.map((x,i)=>radio('slot',x,['9:00 AM','10:30 AM','1:00 PM'][i],'',i===0)).join('')+'</div></section><section><div class="eyebrow">04 / Your details</div><h3>Fictional test client</h3><p>Test Client · sandbox@example.com</p><p class="muted">Real contact details are not collected in this preview.</p></section></div><aside><div class="eyebrow">Your reservation</div><h3>Session summary</h3><div class="line"><span>Duration</span><strong id="duration">60 min</strong></div><div class="line"><span>Session price</span><strong id="price">$100.00</strong></div><div class="line"><span>Time</span><strong id="time">9:00 AM</strong></div><div class="line due"><span>Due today</span><strong>$0</strong></div><p class="muted">Payment at time of service. No gratuities.</p><label class="consent"><input type="checkbox" name="consent" value="yes" required><span>I authorize secure storage of a fictional card for this test. First late cancellation or missed appointment is waived. Subsequent late cancellations (less than 24 hours notice) or no-shows may incur a 50% fee.</span></label><button>Continue to secure card authorization</button><p class="muted">Securely hosted by Stripe. Test card only.</p></aside></div></form><script src="/booking-preview.js" defer></script>',200,{'Set-Cookie':'__Host-tt-test-csrf='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900'});
 }
 if(!uuid(id)||!/^cs_test_[A-Za-z0-9]+$/.test(sid||""))return page("Invalid test reference.",400);
 try{
 const row=await env.DB.prepare("SELECT r.*,c.stripe_customer_id FROM reservations r JOIN clients c ON c.id=r.client_id WHERE r.id=? AND r.consent_version='sandbox-design-v1'").bind(id).first();
 if(!row)return page("Test reference not found.",404);
 const s=await stripe(env,"checkout/sessions/"+sid);
 if(s.mode!=="setup"||s.status!=="complete"||s.client_reference_id!==id||s.customer!==row.stripe_customer_id||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Card setup not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 if(si.status!=="succeeded"||si.customer!==row.stripe_customer_id||si.metadata?.reservation_id!==id||si.metadata?.service_code!==row.service_code||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||""))return page("Card setup not verified.",409);
 await env.DB.prepare("UPDATE reservations SET status='card_saved',stripe_setup_intent_id=?,stripe_payment_method_id=? WHERE id=? AND status IN ('pending','card_saved') AND (stripe_setup_intent_id IS NULL OR stripe_setup_intent_id=?)").bind(si.id,si.payment_method,id,si.id).run();
 const saved=await env.DB.prepare("SELECT status,stripe_setup_intent_id FROM reservations WHERE id=?").bind(id).first();
 if(saved?.status!=="card_saved"||saved.stripe_setup_intent_id!==si.id)return page("Database verification failed.",409);
 return page("<div class=\"intro\"><div class=\"eyebrow\">Preview complete</div><h2>Card saved successfully.</h2><p>Your test authorization has been verified.</p></div><section><div class=\"line\"><span>Session</span><strong>"+services[row.service_code][0]+"</strong></div><div class=\"line\"><span>Duration</span><strong>"+services[row.service_code][2]+" minutes</strong></div><div class=\"line\"><span>Session price</span><strong>$"+row.amount_cents/100+"</strong></div><div class=\"line\"><span>Simulated time</span><strong>"+row.starts_at.slice(11,16)+" Eastern</strong></div><div class=\"line\"><span>Enhancement</span><strong>"+(enhancements[si.metadata.enhancement]||"None").replace("&","&amp;")+"</strong></div><div class=\"line due\"><span>Due today</span><strong>$0</strong></div><p>Stripe setup: succeeded · Database: card_saved</p><p class=\"muted\">No real reservation was created. Calendly booking is intentionally disabled.</p><a href=\"/api/booking-test\">Return to preview</a></section>");
 }catch{return page("Test verification failed. No payment was requested.",503);}
}
export async function onRequestPost(ctx){
 if(!allowed(ctx))return page("Unavailable",404);
 const {request,env}=ctx;const u=new URL(request.url);
 const origin=request.headers.get("Origin");
 if(origin && origin!=="null" && origin!==u.origin)return page("Invalid origin.",403);
 if(request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Invalid origin.",403);
 let stage="form";
 try{
 const f=await request.formData();const id=f.get("id");
 const cookie=(request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith("__Host-tt-test-csrf="))?.split("=")[1];
 if(!uuid(id)||cookie!==id)return page("Test session expired. Reopen the test page.",403);
 if(f.get("consent")!=="yes")return page("Consent required.",400);
 const base=f.get("base"),slot=f.get("slot"),enh=f.get("enhancement");
 if(!["signature","extended"].includes(base)||!slots.includes(slot)||!["","0","1","2","3"].includes(enh))return page("Invalid selection. Reopen the booking preview.",400);
 const service=base+(enh===""?"":"_plus");
 const amount=services[service][1];
 const simulated="2030-01-07T"+slot+":00-05:00";
 stage="database insert";
 await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO clients(id,email) VALUES(?,?)").bind(id,"sandbox@example.com"),env.DB.prepare("INSERT OR IGNORE INTO reservations(id,client_id,service_code,amount_cents,consent_version,consent_at,starts_at) VALUES(?,?,?,?,'sandbox-design-v1',CURRENT_TIMESTAMP,?)").bind(id,id,service,amount,simulated)]);
 stage="database read";
 const row=await env.DB.prepare("SELECT status,consent_version,service_code,amount_cents,starts_at FROM reservations WHERE id=? AND client_id=?").bind(id,id).first();
 if(row?.status!=="pending"||row.consent_version!=="sandbox-design-v1"||row.service_code!==service||row.amount_cents!==amount||row.starts_at!==simulated)return page("Test already completed or invalid.",409);
 stage="Stripe customer creation";
 const c=await stripe(env,"customers",{email:"sandbox@example.com",name:"Fictional Tissue Theory Test", "metadata[reservation_id]":id},"tt-test-customer-"+id);
 stage="database customer update";
 await env.DB.prepare("UPDATE clients SET stripe_customer_id=? WHERE id=? AND (stripe_customer_id IS NULL OR stripe_customer_id=?)").bind(c.id,id,c.id).run();
 stage="Stripe checkout session creation";
 const s=await stripe(env,"checkout/sessions",{mode:"setup",currency:"usd","allowed_payment_method_types[0]":"card",customer:c.id,client_reference_id:id,"setup_intent_data[metadata][reservation_id]":id,"setup_intent_data[metadata][service_code]":service,"setup_intent_data[metadata][enhancement]":enh===""?"none":enh,success_url:u.origin+u.pathname+"?id="+id+"&session_id={CHECKOUT_SESSION_ID}",cancel_url:u.origin+u.pathname},"tt-test-checkout-"+id);
 stage="checkout redirect";
 const target=new URL(s.url);if(target.protocol!=="https:"||target.hostname!=="checkout.stripe.com")throw Error("Unexpected checkout host");
 return new Response(null,{status:303,headers:{Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 }catch(e){return page("<h2>Test checkout diagnostic</h2><p>Failed at: "+stage+"</p><p>"+(e.safeCode||"No additional safe error details")+"</p><p>No payment was requested.</p>",503);}
}
