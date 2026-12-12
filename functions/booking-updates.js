import {takeClientBookingAttempt} from "./_shared/client-booking-throttle.js";
import {brochureIsPublic} from "./_shared/brochure-mode.js";
import {verifyOwner} from "./_shared/owner-access.js";

const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const page=(content,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico?v=tissue-theory"><title>Appointments | The Tissue Theory</title><style>body{background:#f7f2e8;color:#513d30;font:17px/1.6 Georgia,serif;margin:0}main{max-width:540px;margin:3rem auto;padding:1.3rem}img{width:76px}input,button{font:inherit;box-sizing:border-box;min-height:44px;padding:.5rem}input[type=email]{width:100%}button{background:#874934;color:white;border:0}a{color:#874934}</style><main><img src="/assets/logo.webp" alt=""><p>The Tissue Theory · Stafford, Virginia</p>'+content+'<p><a href="/">Back to the website</a></p></main></html>',{status,headers});

export async function onRequest({request,env}){
 const url=new URL(request.url);
 const preview=url.origin==="https://booking-sandbox.the-tissue-theory.pages.dev";
 if(preview){
  if((await verifyOwner(request,env)).ok!==true)return page("<h1>Owner sign-in required</h1>",403);
 }else if(!brochureIsPublic(request,env))return page("<h1>Page unavailable</h1>",404);
 const db=preview?env.DB:env.CLIENT_BOOKING_DB;
 const key=env.CLIENT_BOOKING_RATE_LIMIT_KEY?.trim();
 const signupReady=db&&(preview||/^[A-Za-z0-9_-]{32,128}$/.test(key||""));
 if(url.searchParams.has("export")){
  if(request.method!=="GET"||!(await verifyOwner(request,env)).ok)return page("<h1>Owner sign-in required</h1>",403);
  try{
   const rows=await db.prepare("SELECT email, subscribed_at FROM booking_update_subscribers ORDER BY subscribed_at").all();
   return Response.json(rows.results,{headers:{"Cache-Control":"no-store","Content-Disposition":'attachment; filename="booking-updates.json"'}});
  }catch{return page("<h1>Export unavailable</h1>",503);}
 }
 const closed="<h1>No open appointments</h1><p>Check back soon.</p>";
 if(request.method==="GET")return page(closed+(signupReady?
  '<form method="post"><label for="email">Email address</label><input id="email" name="email" type="email" maxlength="180" autocomplete="email" required><p>We’ll use your email to let you know when appointments open. Signing up does not reserve an appointment.</p><button>Notify me when booking opens</button></form>':""));
 if(request.method!=="POST")return page("<h1>Method unavailable</h1>",405);
 if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return page("<h1>Open a fresh signup form</h1>",403);
 if(!signupReady||!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return page("<h1>Signup unavailable</h1>",503);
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
   if(bytes>1024){await reader.cancel();return page("<h1>Signup form is too large</h1>",413);}
   body+=decoder.decode(value,{stream:true});
  }
  const email=new URLSearchParams(body+decoder.decode()).get("email")?.trim().toLowerCase();
  if(!email||email.length>180||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return page("<h1>Enter a valid email address</h1>",400);
  if(preview){
   if(!email.endsWith("@example.com"))return page("<h1>Use a fictional example.com email in preview</h1>",400);
   await db.prepare("CREATE TABLE IF NOT EXISTS booking_update_subscribers (email TEXT PRIMARY KEY COLLATE NOCASE, subscribed_at INTEGER NOT NULL)").run();
  }else{
   const allowed=await takeClientBookingAttempt(db,key+":booking-updates",request.headers.get("CF-Connecting-IP"));
   if(!allowed.ok)return page("<h1>Try again in a few minutes</h1>",429);
  }
  await db.prepare("INSERT OR IGNORE INTO booking_update_subscribers (email,subscribed_at) VALUES (?,?)").bind(email,Date.now()).run();
  return page("<h1>Thanks for signing up</h1><p>We’ll let you know when appointments open.</p>");
 }catch{return page("<h1>Signup is temporarily unavailable</h1><p>Please try again later.</p>",503);}
}
