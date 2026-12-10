// Read-only availability probe; does not activate event types or create bookings.
import {matchesRehearsalCalendar,rehearsalCalendars} from "../_shared/internal-rehearsal-calendar.js";
import {availableStarts,calendars} from "../_shared/service-catalog.js";
const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const reply=(s,status=200)=>new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Availability check</title><style>body{max-width:720px;margin:40px auto;padding:20px;background:#f7f2e8;color:#513d30;font:17px/1.6 Georgia,serif}table{width:100%;border-collapse:collapse}td,th{padding:12px;border-bottom:1px solid #c8b79c;text-align:left}a{color:#a85c45}</style><h1>The Tissue Theory</h1><h2>Read-only availability check</h2>'+s+'<p>No appointments created or services activated.</p><a href="/api/reserve-preview">Return to booking preview</a>',{status,headers});
const calendarOptions={...calendars,...Object.fromEntries(rehearsalCalendars.map(c=>["rehearsal_"+c.minutes,c]))};
export async function onRequestGet({request,env}){
 if(!new URL(request.url).hostname.endsWith(".the-tissue-theory.pages.dev")||!env.STRIPE_SECRET_KEY?.startsWith("sk_test_")||!env.DB||!env.CALENDLY_API_TOKEN)return reply("Preview unavailable",404);
 const token=env.CALENDLY_API_TOKEN.trim();
 if(!token||/[^\x21-\x7e]/.test(token))return reply("Invalid token formatting",400);
 const get=async path=>{const r=await fetch("https://api.calendly.com/"+path,{headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"manual"});return {status:r.status,data:r.ok?await r.json():null};};
 try{
 const account=await get("users/me");if(account.status!==200||account.data?.resource?.uri!=="https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843")return reply("Account verification failed.",503);
 const start=new Date(Date.now()+86400000+60000),end=new Date(start.getTime()+6*86400000);
 const requested=new URL(request.url).searchParams.get("service")||"signature";
 if(!Object.hasOwn(calendarOptions,requested))return reply("Unknown service.",400);
 const service=calendarOptions[requested];
 const options=Object.entries(calendarOptions).map(([key,item])=>
  `<option value="${key}" ${key===requested?"selected":""}>${item.name.replaceAll("&","&amp;")} · ${item.minutes} min</option>`).join("");
 const form=`<form method="get"><label for="service">Session</label> <select name="service" id="service">${options}</select> <button>Check times</button></form>`;
 const uri="https://api.calendly.com/event_types/"+service.id;
 const e=await get("event_types/"+service.id);
 const event=e.data?.resource;
 if(e.status!==200||event?.uri!==uri||event.duration!==service.minutes||event.is_paid!==false)
  return reply(form+"<p>Calendly could not verify the service duration and payment settings.</p>",503);
 if(requested.startsWith("rehearsal_")){
  if(!matchesRehearsalCalendar(event,service))return reply(form+"<p>The rehearsal configuration could not be verified.</p>",409);
  if(event.active!==true)return reply(form+"<p>The private rehearsal is verified and inactive. Availability will be checked after it is enabled for testing.</p>");
 }
 const q=new URLSearchParams({event_type:uri,start_time:start.toISOString(),end_time:end.toISOString()});
 const a=await get("event_type_available_times?"+q);
 const state=event.active===false?"Inactive in Calendly":"Active in Calendly";
 if(a.status!==200)return reply(form+`<p>${state}. Calendly did not return availability (HTTP ${a.status}).</p>`,503);
 const starts=availableStarts(a.data?.collection,start.getTime(),end.getTime());
 const eastern=new Intl.DateTimeFormat("en-US",{dateStyle:"full",timeStyle:"short",timeZone:"America/New_York"});
 const list=starts.length?"<ul>"+starts.map(time=>"<li>"+eastern.format(time)+" ET</li>").join("")+"</ul>":"<p>Calendly returned no available times in this window.</p>";
 return reply(form+`<p>${state} · ${service.minutes} minutes · Upcoming six-day window after 24 hours’ notice</p>`+list);
 }catch{return reply("Calendly availability is temporarily unavailable.",503);}
}
