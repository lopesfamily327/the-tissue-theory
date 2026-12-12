import {brochureIsPublic} from "./_shared/brochure-mode.js";
import {verifyOwner} from "./_shared/owner-access.js";

const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'none'; script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const page=(content,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico?v=tissue-theory"><title>Appointments | The Tissue Theory</title><style>body{background:#f7f2e8;color:#513d30;font:17px/1.6 Georgia,serif;margin:0}main{max-width:540px;margin:3rem auto;padding:1.3rem}img{width:76px}input,button{font:inherit;box-sizing:border-box;min-height:44px;padding:.5rem}input[type=email],input[type=text]{width:100%}label{display:block;margin-top:12px}button{background:#874934;color:white;border:0}a{color:#874934}</style><main><img src="/assets/logo.webp" alt=""><p>The Tissue Theory · Stafford, Virginia</p>'+content+'<p><a href="/">Back to the website</a></p></main></html>',{status,headers});

const recipient="thetissuetheory@gmail.com";
const subject="Notification of open appointment";
const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function deliveryConfig(env){
 const key=env.BOOKING_ALERT_RESEND_KEY?.trim();
 const from=env.BOOKING_ALERT_FROM?.trim();
 const siteKey=env.BOOKING_ALERT_TURNSTILE_SITE_KEY?.trim();
 const secret=env.BOOKING_ALERT_TURNSTILE_SECRET?.trim();
 return key&&from&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)&&siteKey&&secret?{key,from,siteKey,secret}:null;
}

async function sendAlert(request,config,fields,first,email){
 const token=fields.get("cf-turnstile-response");
 if(!token||token.length>2048)return "challenge";
 const verified=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
  method:"POST",redirect:"error",body:new URLSearchParams({secret:config.secret,response:token}),
 });
 const proof=await verified.json();
 if(!verified.ok||proof.success!==true||proof.hostname!==new URL(request.url).hostname||
  proof.action!=="booking-update")return "challenge";
 const day=new Date().toISOString().slice(0,10);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(email.toLowerCase()+"|"+day));
 const dedupe=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
 const message=await fetch("https://api.resend.com/emails",{
  method:"POST",redirect:"error",
  headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json","Idempotency-Key":"booking-update-"+dedupe},
  body:JSON.stringify({from:config.from,to:[recipient],subject,
   text:first+" ("+email+") requests to be notified when appointments open."}),
 });
 if(!message.ok)return "unavailable";
 const result=await message.json();
 return typeof result.id==="string"&&result.id.length>0?"sent":"unavailable";
}

export async function onRequest({request,env}){
 const url=new URL(request.url);
 const preview=url.origin==="https://booking-sandbox.the-tissue-theory.pages.dev";
 if(preview){
  if((await verifyOwner(request,env)).ok!==true)return page("<h1>Owner sign-in required</h1>",403);
 }else if(!brochureIsPublic(request,env))return page("<h1>Page unavailable</h1>",404);
 if(url.searchParams.has("export")){
  if(request.method!=="GET"||!(await verifyOwner(request,env)).ok)return page("<h1>Owner sign-in required</h1>",403);
  try{
   const db=preview?env.DB:env.CLIENT_BOOKING_DB;
   const rows=await db.prepare("SELECT email, subscribed_at FROM booking_update_subscribers ORDER BY subscribed_at").all();
   return Response.json(rows.results,{headers:{"Cache-Control":"no-store","Content-Disposition":'attachment; filename="booking-updates.json"'}});
  }catch{return page("<h1>Export unavailable</h1>",503);}
 }
 const closed="<h1>No open appointments</h1><p>Check back soon.</p>";
 const delivery=preview?null:deliveryConfig(env);
 if(request.method==="GET")return page(closed+
  (delivery?'<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" defer></script>':"")+
  '<form method="post"><label for="first">First name</label><input id="first" name="first" type="text" maxlength="60" autocomplete="given-name" required>'+
  '<label for="email">Email address</label><input id="email" name="email" type="email" maxlength="180" autocomplete="email" required>'+
  (delivery?'<p>I’ll use your email to let you know when appointments open.</p><div class="cf-turnstile" data-sitekey="'+escape(delivery.siteKey)+'" data-action="booking-update"></div><button>Notify me when booking opens</button>':
   '<p>Prepare a short email request, then send it from your email app. I’ll use your address to let you know when appointments open.</p><button>Prepare email request</button>')+'</form>');
 if(request.method!=="POST")return page("<h1>Method unavailable</h1>",405);
 if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("<h1>Open a fresh request form</h1>",403);
 if(!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return page("<h1>Request form unavailable</h1>",415);
 const reader=request.body?.getReader();
 if(!reader)return page("<h1>Enter your email address</h1>",400);
 let body="";
 try{
  const decoder=new TextDecoder();
  let bytes=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>5000){await reader.cancel();return page("<h1>Signup form is too large</h1>",413);}
   body+=decoder.decode(value,{stream:true});
  }
  const fields=new URLSearchParams(body+decoder.decode());
  const first=fields.get("first")?.trim();
  const email=fields.get("email")?.trim();
  if(!first||first.length>60||/[\x00-\x1f\x7f]/.test(first))return page("<h1>Enter your first name</h1>",400);
  if(!email||email.length>180||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return page("<h1>Enter a valid email address</h1>",400);
  if(preview&&!email.toLowerCase().endsWith("@example.com"))return page("<h1>Use a fictional example.com email in preview</h1>",400);
  if(delivery){
   const result=await sendAlert(request,delivery,fields,first,email);
   if(result==="sent")return page("<h1>Request sent</h1><p>Thanks! I’ll email you when appointments open.</p>");
   if(result==="challenge")return page('<h1>Please retry the verification</h1><p><a href="/booking-updates">Try again</a></p>',400);
   return page('<h1>Request could not be sent</h1><p><a href="/booking-updates">Try again</a></p>',503);
  }
  const draftSubject=encodeURIComponent(subject);
  const message=encodeURIComponent(first+" ("+email+") requested to be notified when The Tissue Theory appointments are available.");
  const recipient=preview?"test@example.com":"thetissuetheory@gmail.com";
  return page('<h1>Send your request</h1><p>Open your email app and send the prepared message to complete your request.</p>'+
   '<p><a href="mailto:'+recipient+'?subject='+draftSubject+'&amp;body='+message.replace(/'/g,"%27")+'">Open email app</a></p><p><a href="/booking-updates">Back to the request form</a></p>');
 }catch{return page("<h1>Request is temporarily unavailable</h1><p>Please try again later.</p>",503);}
}
