// Private preview diagnostic only; no real appointment or payment creation.
const H={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const page=(body,status=200,extra={})=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tissue Theory sandbox</title><style>body{background:#f7f2e8;color:#513d30;font:18px Georgia,serif;max-width:600px;margin:50px auto;padding:24px}button{background:#a85c45;color:white;padding:14px;border:0;font:inherit}small{display:block;margin:16px 0}</style><h1>The Tissue Theory</h1><p>Private sandbox · fictional data only</p>'+body+'</html>',{status,headers:{...H,...extra}});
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
 if(!id&&!sid){const token=crypto.randomUUID();return page('<h2>Practice booking</h2><p>Simulated appointment times; no Calendly reservation will be made.</p><form method="post"><input type="hidden" name="id" value="'+token+'"><p><label>Session <select name="service">'+Object.entries(services).map(([k,v])=>'<option value="'+k+'">'+v[0]+' · '+v[2]+' min · $'+v[1]/100+'</option>').join('')+'</select></label></p><p><label>Enhancement (required for enhanced sessions) <select name="enhancement"><option value="">None</option>'+enhancements.map((x,i)=>'<option value="'+i+'">'+x.replace("&","&amp;")+'</option>').join('')+'</select></label></p><p><label>Example time <select name="slot">'+slots.map(x=>'<option>'+x+'</option>').join('')+'</select></label> (Eastern time, simulated)</p><p>Fictional client: Test Client · sandbox@example.com</p><p>Due today: $0. Payment at appointment.</p><label><input type="checkbox" name="consent" value="yes" required> I agree to save a fictional card for this test. First late cancellation or missed appointment waived; subsequent late cancellations (less than 24 hours notice) or no-shows may incur 50% of the scheduled session price.</label><p><button>Continue to secure test checkout</button></p></form><small>Use only Stripe test card 4242 4242 4242 4242. No real booking or payment.</small>',200,{'Set-Cookie':'__Host-tt-test-csrf='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900'});}
 if(!uuid(id)||!/^cs_test_[A-Za-z0-9]+$/.test(sid||""))return page("Invalid test reference.",400);
 try{
 const row=await env.DB.prepare("SELECT r.*,c.stripe_customer_id FROM reservations r JOIN clients c ON c.id=r.client_id WHERE r.id=? AND r.consent_version='sandbox-flow-v1'").bind(id).first();
 if(!row)return page("Test reference not found.",404);
 const s=await stripe(env,"checkout/sessions/"+sid);
 if(s.mode!=="setup"||s.status!=="complete"||s.client_reference_id!==id||s.customer!==row.stripe_customer_id||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Card setup not verified.",409);
 const si=await stripe(env,"setup_intents/"+s.setup_intent);
 if(si.status!=="succeeded"||si.customer!==row.stripe_customer_id||si.metadata?.reservation_id!==id||si.metadata?.service_code!==row.service_code||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||""))return page("Card setup not verified.",409);
 await env.DB.prepare("UPDATE reservations SET status='card_saved',stripe_setup_intent_id=?,stripe_payment_method_id=? WHERE id=? AND status IN ('pending','card_saved') AND (stripe_setup_intent_id IS NULL OR stripe_setup_intent_id=?)").bind(si.id,si.payment_method,id,si.id).run();
 const saved=await env.DB.prepare("SELECT status,stripe_setup_intent_id FROM reservations WHERE id=?").bind(id).first();
 if(saved?.status!=="card_saved"||saved.stripe_setup_intent_id!==si.id)return page("Database verification failed.",409);
 return page("<h2>Card saved successfully</h2><p>"+services[row.service_code][0]+" · $"+row.amount_cents/100+"</p><p>Simulated time: "+row.starts_at.slice(11,16)+" Eastern</p><p>Enhancement: "+(enhancements[si.metadata.enhancement]||"None").replace("&","&amp;")+"</p><p>Stripe setup: succeeded</p><p>Database: card_saved</p><p>Booking gate: card verified. Calendly creation intentionally disabled.</p><p>Due today: $0. No actual appointment created.</p>");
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
 const service=f.get("service"),slot=f.get("slot"),enh=f.get("enhancement");
 if(!Object.hasOwn(services,service)||!slots.includes(slot)|| (service.endsWith("_plus")?!["0","1","2","3"].includes(enh):enh!==""))return page("Select a matching service and enhancement.",400);
 const amount=services[service][1];
 const simulated="2030-01-07T"+slot+":00-05:00";
 stage="database insert";
 await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO clients(id,email) VALUES(?,?)").bind(id,"sandbox@example.com"),env.DB.prepare("INSERT OR IGNORE INTO reservations(id,client_id,service_code,amount_cents,consent_version,consent_at,starts_at) VALUES(?,?,?,?,'sandbox-flow-v1',CURRENT_TIMESTAMP,?)").bind(id,id,service,amount,simulated)]);
 stage="database read";
 const row=await env.DB.prepare("SELECT status,consent_version,service_code,amount_cents,starts_at FROM reservations WHERE id=? AND client_id=?").bind(id,id).first();
 if(row?.status!=="pending"||row.consent_version!=="sandbox-flow-v1"||row.service_code!==service||row.amount_cents!==amount||row.starts_at!==simulated)return page("Test already completed or invalid.",409);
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
