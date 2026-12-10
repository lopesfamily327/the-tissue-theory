// Owner-only integration test. Fixed fictional identity, no real appointment or payment.
import {verifyOwner} from "../_shared/owner-access.js";
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://checkout.stripe.com; frame-ancestors 'none'; base-uri 'none'"};
const menus={signature:[60,100],extended:[90,145]};
const extras=["None","Restorative Foot Massage","Head and Scalp Massage","Restorative Facial Massage","Assisted Stretching"];
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const page=(body,status=200,headers={})=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reservation integration test</title><style>body{background:#f7f2e8;color:#513d30;font:16px/1.6 Georgia,serif}main{max-width:720px;margin:auto;padding:24px}header{text-align:center}img{width:75px}section{background:#fffdf7;border:1px solid #c8b79c;padding:22px;margin:18px 0}label{display:block;margin:12px 0}select,button{font:inherit;padding:10px}button{background:#a85c45;color:white;border:0}a{color:#874934}</style><main><header><img src="/assets/logo.webp" alt=""><h1>THE TISSUE THEORY</h1><p>Private reservation integration test</p></header>'+body+'<p><a href="/api/business-desk">Business Desk</a></p></main></html>',{status,headers:{...H,...headers}});
const selection=(base,extra)=>Object.hasOwn(menus,base)&&/^[0-4]$/.test(extra||"")?{base,extra,minutes:menus[base][0]+(extra==="0"?0:15),price:menus[base][1]+(extra==="0"?0:25)}:null;
const summary=m=>'<p>'+ (m.base==="signature"?"Signature Bodywork":"Extended Signature Bodywork")+' · '+m.minutes+' minutes · $'+m.price+'</p><p>Enhancement: '+esc(extras[Number(m.extra)])+'</p><p>Fictional client: Jane Test · jane@example.com</p><p>Due now: $0</p>';
async function stripe(env,path,params,key){
 const token=env.STRIPE_SECRET_KEY.trim();if(!/^sk_test_[A-Za-z0-9_]+$/.test(token))throw Error("Test key required");
 const headers={Authorization:"Bearer "+token,Accept:"application/json"};
 if(params){headers["Content-Type"]="application/x-www-form-urlencoded";headers["Idempotency-Key"]=key;}
 const r=await fetch("https://api.stripe.com/v1/"+path,{method:params?"POST":"GET",headers,body:params?new URLSearchParams(params):undefined,redirect:"manual"});
 let d;try{d=await r.json();}catch{throw Object.assign(Error("Stripe response"),{safe:"Non-JSON response HTTP "+r.status});}
 if(!r.ok)throw Object.assign(Error("Stripe request"),{safe:[r.status,d.error?.type,d.error?.code,d.error?.param].filter(x=>typeof x==="number"||(typeof x==="string"&&/^[a-zA-Z0-9_\[\].-]{1,100}$/.test(x))).join(" / ")});
 if(d.livemode!==false)throw Object.assign(Error("Mode check"),{safe:"Response did not explicitly confirm test mode"});return d;
}
export async function onRequest({request,env}){
 const u=new URL(request.url),owner=await verifyOwner(request,env);
 if(!owner.ok||!u.hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_"))return page("Private test only.",403);
 let stage="Request validation";
 try{
 if(request.method==="GET"){
 const session=u.searchParams.get("session_id");
 if(session){
 if(!/^cs_test_[A-Za-z0-9]+$/.test(session))return page("Invalid test reference.",400);
 stage="Read Checkout Session";const s=await stripe(env,"checkout/sessions/"+session);
 if(s.mode!=="setup"||s.status!=="complete"||s.metadata?.purpose!=="fictional-reservation-link"||!/^seti_[A-Za-z0-9]+$/.test(s.setup_intent||""))return page("Setup not verified.",409);
 stage="Read SetupIntent";const si=await stripe(env,"setup_intents/"+s.setup_intent),m=selection(s.metadata.base,s.metadata.extra),ref=s.metadata.reservation;
 if(!m||!/^[-0-9a-f]{36}$/.test(ref||"")||si.status!=="succeeded"||si.customer!==s.customer||!/^cus_[A-Za-z0-9]+$/.test(s.customer||"")||!/^pm_[A-Za-z0-9]+$/.test(si.payment_method||"")||["purpose","reservation","base","extra"].some(k=>si.metadata?.[k]!==s.metadata[k]))return page("Reservation linkage not verified.",409);
 stage="Read customer and card";const [c,p]=await Promise.all([stripe(env,"customers/"+s.customer),stripe(env,"payment_methods/"+si.payment_method)]);
 if(c.name!=="Jane Test"||c.email!=="jane@example.com"||c.metadata?.reservation!==ref||c.metadata?.purpose!=="fictional-reservation-link"||p.customer!==c.id||p.type!=="card")return page("Client or card linkage not verified.",409);
 return page('<section><h2>Reservation and test card linked</h2>'+summary(m)+'<p>Reference: '+esc(ref)+'</p><p>Stripe customer, Checkout Session, SetupIntent and attached test card verified against the same reservation reference.</p><p>No calendar appointment created. No charge. No client email sent.</p></section>');
 }
 const nonce=crypto.randomUUID();
 return page('<section><h2>Test reservation</h2><p>Uses a fixed fictional client. No real contact information is requested.</p><form method="post"><input type="hidden" name="nonce" value="'+nonce+'"><label>Service <select name="base"><option value="signature">Signature · 60 min · $100</option><option value="extended">Extended · 90 min · $145</option></select></label><label>Enhancement <select name="extra">'+extras.map((x,i)=>'<option value="'+i+'">'+esc(x)+(i?" · +15 min / $25":"")+'</option>').join("")+'</select></label><label><input type="checkbox" name="consent" value="yes" required> Create a fictional Stripe test customer and save a test card only. No payment or appointment.</label><button>Continue to Stripe test setup</button></form></section>',200,{"Set-Cookie":"__Host-tt-link-csrf="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=1800"});
 }
 if(request.method!=="POST")return page("Method not allowed.",405);
 const origin=request.headers.get("Origin");if((origin&&origin!=="null"&&origin!==u.origin)||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("Invalid origin.",403);
 if(!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return page("Invalid form.",400);
 const raw=await request.text();if(raw.length>4000)return page("Form too large.",413);
 const f=new URLSearchParams(raw),nonce=f.get("nonce"),cookie=(request.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("__Host-tt-link-csrf="))?.slice("__Host-tt-link-csrf=".length),m=selection(f.get("base"),f.get("extra"));
 if(!m||!/^[-0-9a-f]{36}$/.test(nonce||"")||cookie!==nonce||f.get("consent")!=="yes")return page("Invalid or expired test form.",400);
 const metadata={purpose:"fictional-reservation-link",reservation:nonce,base:m.base,extra:m.extra};
 stage="Create test customer";const c=await stripe(env,"customers",{name:"Jane Test",email:"jane@example.com",...Object.fromEntries(Object.entries(metadata).map(([k,v])=>["metadata["+k+"]",v]))},"tt-link-customer-"+nonce);
 if(!/^cus_[A-Za-z0-9]+$/.test(c.id||""))throw Error("Unexpected customer");
 stage="Create test Checkout Session";const s=await stripe(env,"checkout/sessions",{mode:"setup",currency:"usd","allowed_payment_method_types[0]":"card",customer:c.id,success_url:u.origin+u.pathname+"?session_id={CHECKOUT_SESSION_ID}",cancel_url:u.origin+u.pathname,...Object.fromEntries(Object.entries(metadata).flatMap(([k,v])=>[["metadata["+k+"]",v],["setup_intent_data[metadata]["+k+"]",v]]))},"tt-link-session-"+nonce);
 stage="Verify Checkout redirect";const target=new URL(s.url);if(target.protocol!=="https:"||target.hostname!=="checkout.stripe.com"||!/^cs_test_/.test(s.id||""))throw Error("Unexpected checkout");
 return new Response(null,{status:303,headers:{Location:target.href,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 }catch(e){return page("<h2>Test integration diagnostic</h2><p>Failed at: "+esc(stage)+"</p><p>"+esc(e.safe||"No additional safe error details")+"</p><p>No charge or calendar appointment was attempted. Test objects may exist.</p><p><a href=\"/api/reservation-link-test\">Start a fresh test</a></p>",503);}
}
