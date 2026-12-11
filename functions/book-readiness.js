import {verifyOwner} from "./_shared/owner-access.js";
import {clientBookingConfig} from "./_shared/client-booking-config.js";
import {clientCalendarIssues} from "./_shared/client-calendar.js";
import {services} from "./_shared/service-catalog.js";

const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow",
 "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"};
const escape=value=>String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const view=(content,status=200)=>new Response(
 '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>Booking readiness | The Tissue Theory</title><style>body{background:#f7f2e8;color:#513d30;font:17px/1.5 Georgia,serif}main{max-width:700px;margin:24px auto;padding:20px}li{margin:10px 0}h1{font-weight:400}</style>'+
 '<main><h1>Booking readiness</h1>'+content+'</main></html>',{status,headers});
const check=(label,result)=>"<li><strong>"+escape(label)+"</strong> · "+escape(result)+"</li>";

export async function onRequestGet({request,env}){
 const url=new URL(request.url);
 const preview=url.hostname==="booking-sandbox.the-tissue-theory.pages.dev";
 if(url.protocol!=="https:"||(!preview&&url.hostname!==env.CLIENT_BOOKING_HOST))return view("<p>Unavailable.</p>",404);
 if(!(await verifyOwner(request,env)).ok)return view("<p>Owner sign-in is required.</p>",403);
 const config=clientBookingConfig(request,{...env,CLIENT_BOOKING_MODE:preview?"owner-preview":"live"});
 if(!config)return view("<p>Booking configuration is incomplete. Verify the domain, booking database, separate provider credentials, request limit key, account owner, location and all four event IDs.</p>",503);
 const provider=async (url,token)=>{
  const response=await fetch(url,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});
  if(!response.ok)throw Error("Provider check failed");
  return response.json();
 };
 const cases=[
  ["Database",async()=>{
   const result=await config.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('client_booking_requests','client_booking_releases','client_booking_attempts','client_booking_outcomes','client_booking_payments')").all();
   const tables=new Set((result.results||[]).map(table=>table.name));
   return tables.has("client_booking_requests")&&tables.has("client_booking_releases")&&tables.has("client_booking_outcomes")&&tables.has("client_booking_payments")&&(!config.live||tables.has("client_booking_attempts"))?"Booking schema found":"Apply the booking schema";
  }],
  ["Stripe",async()=>{
   const balance=await provider("https://api.stripe.com/v1/balance",config.stripeKey);
   return balance.livemode===config.live?(config.live?"Live credentials verified":"Test credentials verified"):"Stripe mode mismatch";
  }],
  ["Calendly account",async()=>{
   const result=await provider("https://api.calendly.com/users/me",config.calendarToken);
   return result.resource?.uri===config.owner?"Owner account verified":"Calendar account mismatch";
  }],
  ...Object.entries(services).map(([key,service])=>[service.minutes+" minutes",async()=>{
   const result=await provider("https://api.calendly.com/event_types/"+config.ids[key],config.calendarToken);
   const issues=clientCalendarIssues(config,key,result.resource);
   if(issues.length)return issues.join(". ");
   return result.resource.active===true?"Configuration verified · event active":"Configuration verified · event inactive";
  }]),
 ];
 const checks=await Promise.all(cases.map(async ([label,run])=>{
  try{return check(label,await run());}catch{return check(label,"Could not verify");}
 }));
 const releaseState=preview?"Owner sandbox preview":env.CLIENT_BOOKING_MODE==="live"?"Live mode configured":"Live booking is off";
 return view("<p>"+releaseState+"</p><ul>"+checks.join("")+"</ul>"+
  "<p>Verify availability, confirmation emails, Stripe-hosted checkout and recovery through a complete rehearsal before publishing.</p>");
}
