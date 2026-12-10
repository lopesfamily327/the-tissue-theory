// Read-only checkout rehearsal; no Stripe payment creation endpoint exists here.
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);
const page=(s,status=200)=>new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Checkout preview | The Tissue Theory</title><style>*{box-sizing:border-box}body{margin:0;background:#f7f2e8;color:#513d30;font:16px/1.6 Georgia,serif}main{max-width:740px;margin:32px auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:20px}img{width:80px;mix-blend-mode:multiply}h1{font-size:26px;font-weight:400;letter-spacing:.12em}h2,h3{font-weight:400}section{padding:24px;background:#fffdf7;border:1px solid #c8b79c;margin:20px 0}.line{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e0d5c5;padding:13px 0}.muted,small{font:13px/1.6 system-ui,sans-serif;color:#726759}.good{color:#4d6548}.warn{color:#8a583f}a{color:#874934}button{padding:14px 20px;background:#a85c45;color:white;border:0;font:inherit}button:disabled{background:#c8b79c;color:#513d30}label{display:block;margin:12px 0}</style></head><body><main><header><img src="/assets/logo.webp" alt=""><h1>THE TISSUE THEORY</h1><p class="muted">Business Desk · Checkout rehearsal</p></header><p><a href="/api/business-desk">← Return to Business Desk</a></p>'+s+'<p class="muted">Read-only preview. No card is charged, no payment is created, no receipt is sent. Technical test appointments are not massage services.</p></main></body></html>',{status,headers:H});
const allowed=({request,env})=>new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")&&/^sk_test_[A-Za-z0-9_]+$/.test(env.STRIPE_SECRET_KEY?.trim()||"")&&env.DB&&request.headers.get("Cf-Access-Jwt-Assertion");
async function read(env,path){const r=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+env.STRIPE_SECRET_KEY.trim(),Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Stripe read failed");const d=await r.json();if(d.livemode!==false)throw Error("Sandbox required");return d;}
const menus={signature:[60,10000,"Signature Bodywork"],extended:[90,14500,"Extended Signature Bodywork"]};
const extras={"0":"Restorative Foot Massage","1":"Head & Scalp Massage","2":"Restorative Facial Massage","3":"Assisted Stretching"};
export async function onRequestGet(ctx){
 if(!allowed(ctx))return page("Private preview sign-in required.",403);
 const {env}=ctx;
 try{
 const t=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='internal_booking_tests'").first();
 const rows=t?(await env.DB.prepare("SELECT setup_id,slot FROM internal_booking_tests WHERE status='confirmed' ORDER BY created_at DESC LIMIT 3").all()).results||[]:[];
 const fmt=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
 const cards=await Promise.all(rows.map(async r=>{
 let desc="Not verified",price=null,card=false,extra="None",duration=null;
 try{
 if(!/^seti_[A-Za-z0-9]+$/.test(r.setup_id))throw Error("Invalid reference");
 const s=await read(env,"setup_intents/"+r.setup_id);
 if(s.id!==r.setup_id||s.status!=="succeeded"||s.metadata?.purpose!=="internal-calendar-test"||s.metadata?.slot!==r.slot||!/^pm_[A-Za-z0-9]+$/.test(s.payment_method||"")||!/^cus_[A-Za-z0-9]+$/.test(s.customer||""))throw Error("Setup not verified");
 const p=await read(env,"payment_methods/"+s.payment_method);
 card=p.id===s.payment_method&&p.type==="card"&&p.customer===s.customer;
 const b=s.metadata.demo_base,e=s.metadata.demo_enhancement;
 if(Object.hasOwn(menus,b)&&(e==="none"||Object.hasOwn(extras,e))){
 const m=menus[b];desc=m[2];price=m[1]+(e==="none"?0:2500);duration=m[0]+(e==="none"?0:15);extra=e==="none"?"None":extras[e];
 }else desc="Earlier test — no service selection recorded";
 }catch{}
 const when=Number.isFinite(Date.parse(r.slot))?fmt.format(new Date(r.slot))+" ET":"Unknown";
 return '<section><p class="muted">Original internal test time: '+esc(when)+'</p><h3>'+esc(desc)+'</h3><div class="line"><span>Saved test card</span><strong class="'+(card?"good":"warn")+'">'+(card?"Verified":"Not verified")+'</strong></div><div class="line"><span>Demonstration duration</span><strong>'+(duration===null?"Not recorded":duration+" minutes")+'</strong></div><div class="line"><span>Enhancement</span><strong>'+esc(extra)+'</strong></div><div class="line"><span>Example session amount</span><strong>'+(price===null?"Not recorded":money(price))+'</strong></div><div class="line"><span>Actual amount to charge now</span><strong>$0.00</strong></div><p class="muted">This is an internal 15-minute calendar test, not a billable massage. The intended service price is a rehearsal only. Owner authentication and charge controls must be verified before payment actions are enabled.</p><button disabled>Collect payment — disabled</button></section>';
 }));
 return page('<h2>Review session payment</h2><p>Prices are calculated from the saved demonstration selection, never from a manually entered amount.</p>'+(cards.join("")||'<section><p>No confirmed internal test bookings yet.</p><a href="/api/live-test-calendar">Run an internal booking test</a></section>')+'<p><a href="https://dashboard.stripe.com/test/payments">Open Stripe test payments</a></p>');
 }catch{return page("<h2>Checkout unavailable</h2><p>Unable to verify test records. No payment was attempted.</p>",503);}
}
