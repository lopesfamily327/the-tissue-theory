import {ensurePreviewBookingSchema} from "./_shared/client-booking-schema.js";
import {clientBookingConfig} from "./_shared/client-booking-config.js";
import {verifyOwner} from "./_shared/owner-access.js";
import {services} from "./_shared/service-catalog.js";

const headers={
 "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"same-origin",
 "X-Robots-Tag":"noindex, nofollow",
 "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dates=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
const currency=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const reply=(content,status=200,extra={})=>new Response(
 '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>Client Bookings | The Tissue Theory</title><style>body{margin:0;background:#f7f2e8;color:#513d30;font:16px/1.5 Georgia,serif}main{max-width:860px;margin:auto;padding:20px}h1,h2{font-weight:400}article{background:#fffdf7;border:1px solid #c8b79c;padding:16px;margin:12px 0}a{color:#874934}p{overflow-wrap:anywhere}</style>'+
 '<main><h1>Client bookings</h1>'+content+'</main></html>',{headers:{...headers,...extra},status});

const reviewCookie="__Host-tt-owner-booking-review";
const bookingId=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

export async function onRequestGet({request,env}){
 const config=clientBookingConfig(request,env);
 if(!config)return reply("<p>Booking management is closed.</p>",404);
 if(!(await verifyOwner(request,env)).ok)return reply("<p>Owner sign-in is required.</p>",403);
 try{
  await ensurePreviewBookingSchema(config);
  const nonce=crypto.randomUUID();
  const result=await config.db.prepare(
   "SELECT b.id,b.service_code,b.start_time,b.first_name,b.last_name,b.email,b.first_visit,b.goal,b.enhancement,b.stripe_customer,b.status,b.hold_until,r.verified_at AS released_at "+
   "FROM client_booking_requests b LEFT JOIN client_booking_releases r ON r.booking_id=b.id "+
   "WHERE b.status IN ('confirmed','review','submitting') ORDER BY b.start_time DESC LIMIT 75"
  ).all();
  const states={confirmed:"Booked",review:"Needs review",submitting:"Booking submitted; verify its status"};
  const cards=(result.results||[]).map(row=>{
   const service=Object.hasOwn(services,row.service_code)?services[row.service_code]:null;
   const firstLine=service?escape(service.name)+" · "+currency.format(service.cents/100):"Service requires review";
   const when=Number.isFinite(Date.parse(row.start_time))?escape(dates.format(new Date(row.start_time)))+" ET":"Appointment time unavailable";
   const intake=row.status==="confirmed"?"<p>"+[
    row.first_visit==="yes"?"First visit":"Returning client",row.goal&&"Goal: "+row.goal,
    row.enhancement&&"Enhancement: "+row.enhancement
   ].filter(Boolean).map(escape).join(" · ")+"</p>":"";
   const accountLink=row.status==="confirmed"&&/^cus_[A-Za-z0-9]+$/.test(row.stripe_customer||"")?
    '<p><a href="https://dashboard.stripe.com/'+(config.live?"":"test/")+"customers/"+escape(row.stripe_customer)+'">Open saved customer in Stripe</a></p>':"";
   const action=row.status==="review"&&!row.released_at&&row.hold_until<=Date.now()&&bookingId(row.id)?
    '<form method=post><input type=hidden name=id value="'+escape(row.id)+'"><input type=hidden name=nonce value="'+nonce+'"><button>Check Calendly and release hold if unbooked</button></form>':"";
   return "<article><h2>"+escape(row.released_at?"Hold released":states[row.status])+"</h2><p>"+when+" · "+firstLine+"</p><p>"+escape(row.first_name)+" "+escape(row.last_name)+" · "+escape(row.email)+"</p>"+intake+accountLink+action+"</article>";
  }).join("");
  return reply('<p><a href="https://calendly.com/app">Open Calendly</a></p>'+
   "<p>Verify current appointment status in Calendly before collecting payment. Booking status here records the site's original confirmation.</p>"+
   (cards||"<p>No confirmed or unresolved booking requests.</p>"),200,{"Set-Cookie":reviewCookie+"="+nonce+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=900"});
 }catch{return reply("<p>Client bookings could not be loaded.</p>",503);}
}

export async function onRequestPost({request,env}){
 const config=clientBookingConfig(request,env);
 if(!config)return reply("<p>Booking management is closed.</p>",404);
 if(!(await verifyOwner(request,env)).ok)return reply("<p>Owner sign-in is required.</p>",403);
 const origin=new URL(request.url).origin;
 if(request.headers.get("Origin")!==origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return reply("<p>Invalid review origin.</p>",403);
 try{
  await ensurePreviewBookingSchema(config);
  const form=await request.formData();
  const nonce=(request.headers.get("Cookie")||"").split(";").map(value=>value.trim())
   .find(value=>value.startsWith(reviewCookie+"="))?.slice(reviewCookie.length+1);
  const id=form.get("id");
  if(!nonce||nonce!==form.get("nonce")||!bookingId(id))return reply("<p>Review expired. Reopen Client Bookings.</p>",403);
  const row=await config.db.prepare("SELECT id,service_code,start_time,email,status,hold_until,calendly_event,calendly_invitee FROM client_booking_requests WHERE id=?").bind(id).first();
  const time=Date.parse(row?.start_time);
  if(!row||row.status!=="review"||row.hold_until>Date.now()||row.calendly_event||row.calendly_invitee
   ||!Number.isFinite(time)||!Object.hasOwn(config.ids,row.service_code))return reply("<p>This request is not eligible for release.</p>",409);
  const query=new URLSearchParams({user:config.owner,invitee_email:row.email,status:"active",count:"100",
   min_start_time:new Date(time-1000).toISOString(),max_start_time:new Date(time+1000).toISOString()});
  const provider=await fetch("https://api.calendly.com/scheduled_events?"+query,{
   headers:{Authorization:"Bearer "+config.calendarToken,Accept:"application/json"},redirect:"manual",
  });
  if(!provider.ok)return reply("<p>Calendly could not verify the booking. The hold remains in place.</p>",503);
  const result=await provider.json();
  if(!Array.isArray(result.collection)||result.pagination?.next_page||result.pagination?.next_page_token)
   return reply("<p>Calendly returned an incomplete result. The hold remains in place.</p>",409);
  if(result.collection.length)return reply("<p>Calendly found an active appointment for this client at that time. The hold remains in place.</p>",409);
  const saved=await config.db.prepare(`INSERT OR IGNORE INTO client_booking_releases (booking_id,verified_at)
   SELECT id,? FROM client_booking_requests
   WHERE id=? AND status='review' AND hold_until<=? AND calendly_event IS NULL AND calendly_invitee IS NULL`)
   .bind(Date.now(),id,Date.now()).run();
  if(saved.meta?.changes!==1)return reply("<p>The hold was already released or the request changed.</p>",409);
  return new Response(null,{status:303,headers:{Location:"/book-desk","Cache-Control":"no-store"}});
 }catch{return reply("<p>Release could not be verified. Check the booking in Calendly.</p>",503);}
}
