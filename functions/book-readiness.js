import {questions} from "./_shared/client-intake.js";
import {enhancements} from "./_shared/rehearsal-intake.js";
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
 const pass=message=>({ok:true,message});
 const fail=message=>({ok:false,message});
 const cases=[
  ["Database",async()=>{
   const result=await config.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('client_booking_requests','client_booking_releases','client_booking_attempts','client_booking_outcomes','client_booking_payments','client_booking_card_dates')").all();
   const tables=new Set((result.results||[]).map(table=>table.name));
   return tables.has("client_booking_requests")&&tables.has("client_booking_releases")&&tables.has("client_booking_outcomes")&&tables.has("client_booking_payments")&&tables.has("client_booking_card_dates")&&(!config.live||tables.has("client_booking_attempts"))?pass("Booking schema found"):fail("Apply the booking schema");
  }],
  ["Stripe",async()=>{
   const balance=await provider("https://api.stripe.com/v1/balance",config.stripeKey);
   return balance.livemode===config.live?pass(config.live?"Live credentials verified":"Test credentials verified"):fail("Stripe mode mismatch");
  }],
  ["Calendly account",async()=>{
   const result=await provider("https://api.calendly.com/users/me",config.calendarToken);
   return result.resource?.uri===config.owner?pass("Owner account verified"):fail("Calendar account mismatch");
  }],
  ...Object.entries(services).map(([key,service])=>[service.minutes+" minutes",async()=>{
   const result=await provider("https://api.calendly.com/event_types/"+config.ids[key],config.calendarToken);
   const issues=clientCalendarIssues(config,key,result.resource);
   if(issues.length)return fail(issues.join(". "));
   try{
    const choices=key.endsWith("_plus")?enhancements:[null];
    const fixture={first_name:"Test",last_name:"Client",email:"test@example.com",phone:"202-555-0142",first_visit:"yes",goal:"Mobility"};
    for(const enhancement of choices){
     const answers=questions(result.resource,{...fixture,enhancement},config.live);
     const expected=config.live?(enhancement?8:7):1;
     if(answers.length<expected)return fail("Booking questions are missing");
    }
   }catch{return fail("Booking questions or enhancement choices could not be matched");}
   if(config.live&&env.CLIENT_BOOKING_MODE==="live"&&result.resource.active!==true)
    return fail("Event is inactive while live booking is configured");
   return pass(result.resource.active===true?"Configuration verified · event active":"Configuration verified · event inactive");
  }]),
 ];
 const checks=await Promise.all(cases.map(async ([label,run])=>{
  try{return {label,...await run()};}catch{return {label,...fail("Could not verify")};}
 }));
 const ready=checks.every(result=>result.ok);
 const releaseState=preview?"Owner sandbox preview":env.CLIENT_BOOKING_MODE==="live"?"Live mode configured":"Live booking is off";
 return view("<p>"+releaseState+"</p><p><strong>"+(ready?"Configuration checks passed":"Configuration needs attention")+
  "</strong></p><ul>"+checks.map(({label,ok,message})=>check(label,(ok?"Passed · ":"Review · ")+message)).join("")+"</ul>"+
  "<p>This page checks provider settings and the database. Rehearsal and approval are tracked separately.</p>",ready?200:503);
}
