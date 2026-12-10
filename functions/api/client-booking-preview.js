// Owner-only, non-persistent client-form preview. No bookings, payment calls or client data storage.
import {verifyOwner} from "../_shared/owner-access.js";
const H={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"};
const services=[["signature","3bf40b55-a5bf-4fc7-9355-415b6ecbbc80",60,100],["signature-plus","a5fce0da-5d63-49dc-a810-58b282c23528",75,125],["extended","65cec9ee-a0e9-458d-897b-ef13a78f51c3",90,145],["extended-plus","96ed617d-8d43-4c9e-9a1a-cdd1cdcf148a",105,170]];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const page=(body,status=200)=>new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Client booking preview | The Tissue Theory</title><style>*{box-sizing:border-box}body{background:#f7f2e8;color:#513d30;font:16px/1.6 Georgia,serif;margin:0}main{max-width:760px;margin:auto;padding:24px}header{text-align:center;border-bottom:1px solid #b9a487;padding:15px}img{width:76px}h1,h2,h3{font-weight:400}h1{letter-spacing:.1em;font-size:26px}section{background:#fffdf7;border:1px solid #c8b79c;padding:22px;margin:18px 0}small,.muted{font:13px/1.6 system-ui,sans-serif;color:#726759}label,legend{display:block;margin:12px 0 6px}input:not([type=radio]):not([type=checkbox]),textarea{width:100%;padding:11px;border:1px solid #b9a487;background:white;font:inherit;color:inherit}fieldset{border:0;padding:0;margin:18px 0}a{color:#874934}.service{display:block;padding:12px;border:1px solid #c8b79c;margin:8px 0;text-decoration:none}.selected{background:#e8ede3;border-color:#65765e}button{background:#a85c45;color:white;border:0;padding:14px;font:inherit;opacity:.6}.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:480px){.row{grid-template-columns:1fr}}</style><main><header><img src="/assets/logo.webp" alt=""><h1>THE TISSUE THEORY</h1><p class="muted">Private client booking form preview</p></header>${body}<p><a href="/api/business-desk">Return to Business Desk</a> · <a href="/api/live-test-calendar">Existing technical test</a></p></main></html>`,{status,headers:H});
function question(q,i){
 const n="q"+i, title=esc(q.name)+(q.required?" *":""), req=q.required?" required":"";
 const choices=Array.isArray(q.answer_choices)?q.answer_choices:[];
 if(q.type==="single_select"||q.type==="multi_select"){
 if(!choices.length||q.include_other)throw Error("Unsupported choice configuration");
 return '<fieldset><legend>'+title+'</legend>'+choices.map((a,j)=>'<label><input type="'+(q.type==="single_select"?"radio":"checkbox")+'" name="'+n+'" value="'+j+'"'+((q.type==="single_select"||choices.length===1)?req:"")+'> '+esc(a)+'</label>').join("")+'</fieldset>';
 }
 if(!["string","text","phone_number"].includes(q.type))throw Error("Unsupported question type");
 const type=q.type==="phone_number"?"tel":/^email\s*$/i.test(q.name)?"email":"text";
 return '<label for="'+n+'">'+title+'</label>'+(q.type==="text"?'<textarea id="'+n+'" rows="3"'+req+'></textarea>':'<input id="'+n+'" type="'+type+'"'+req+' autocomplete="off">');
}
export async function onRequestGet({request,env}){
 const owner=await verifyOwner(request,env);
 if(!owner.ok||!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_"))return page("Private preview only.",403);
 const token=env.CALENDLY_API_TOKEN?.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return page("Calendar configuration missing.",503);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});if(!r.ok)throw Error("Calendar read failed");return (await r.json()).resource;};
 try{
 const account=await get("users/me");if(account?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")throw Error("Unexpected account");
 const records=await Promise.all(services.map(async ([key,id,duration,price])=>{const e=await get("event_types/"+id);if(e?.uri!=="https://api.calendly.com/event_types/"+id||e.duration!==duration||e.is_paid!==false||!Array.isArray(e.custom_questions))throw Error("Service configuration changed");return {key,e,duration,price};}));
 const selected=new URL(request.url).searchParams.get("service")||"signature";
 const r=records.find(x=>x.key===selected);if(!r)return page("Unknown service.",400);
 const menu=records.map(x=>'<a class="service '+(x.key===selected?"selected":"")+'" href="?service='+x.key+'">'+esc(x.e.name)+' · '+x.duration+' min · $'+x.price+'<br><small>'+ (x.e.active?"Active in Calendly":"Inactive in Calendly")+'</small></a>').join("");
 const qs=r.e.custom_questions.filter(q=>q.enabled).sort((a,b)=>a.position-b.position);
 return page('<section><h2>Choose your session</h2>'+menu+'<p class="muted">Service names, durations and questions read from Calendly now. Prices use the approved preview price list. No availability is simulated.</p></section><section><h2>Your appointment details</h2><p class="muted">Preview only. Use fictional information. Fields are not submitted or stored. * Required in Calendly.</p>'+qs.map(question).join("")+'</section><section><h2>Payment information</h2><p>Card on file through Stripe; payment at time of service. No gratuities.</p><p><strong>Due at booking: $0.00</strong></p><p class="muted">Card collection and actual scheduling are deliberately disconnected in this preview.</p><button disabled>Continue to secure card setup</button></section>');
 }catch{return page('<h2>Preview unavailable</h2><p>Calendar settings could not be verified or a question type is unsupported. No booking or payment was attempted.</p>',503);}
}
export function onRequestPost(){return page("This preview does not accept submissions.",405);}
