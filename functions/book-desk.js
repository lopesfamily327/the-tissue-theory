import {ensurePreviewBookingSchema} from "./_shared/client-booking-schema.js";
import {clientBookingConfig} from "./_shared/client-booking-config.js";
import {verifyOwner} from "./_shared/owner-access.js";
import {services} from "./_shared/service-catalog.js";

const headers={
 "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer",
 "X-Robots-Tag":"noindex, nofollow",
 "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
};
const escape=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dates=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeStyle:"short",timeZone:"America/New_York"});
const currency=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const reply=(content,status=200)=>new Response(
 '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>Client Bookings | The Tissue Theory</title><style>body{margin:0;background:#f7f2e8;color:#513d30;font:16px/1.5 Georgia,serif}main{max-width:860px;margin:auto;padding:20px}h1,h2{font-weight:400}article{background:#fffdf7;border:1px solid #c8b79c;padding:16px;margin:12px 0}a{color:#874934}p{overflow-wrap:anywhere}</style>'+
 '<main><h1>Client bookings</h1>'+content+'</main></html>',{headers,status});

export async function onRequestGet({request,env}){
 const config=clientBookingConfig(request,env);
 if(!config)return reply("<p>Booking management is closed.</p>",404);
 if(!(await verifyOwner(request,env)).ok)return reply("<p>Owner sign-in is required.</p>",403);
 try{
  await ensurePreviewBookingSchema(config);
  const result=await config.db.prepare(
   "SELECT service_code,start_time,first_name,last_name,email,stripe_customer,status FROM client_booking_requests "+
   "WHERE status IN ('confirmed','review','submitting') ORDER BY start_time DESC LIMIT 75"
  ).all();
  const states={confirmed:"Booked",review:"Needs review",submitting:"Booking submitted; verify its status"};
  const cards=(result.results||[]).map(row=>{
   const service=Object.hasOwn(services,row.service_code)?services[row.service_code]:null;
   const firstLine=service?escape(service.name)+" · "+currency.format(service.cents/100):"Service requires review";
   const when=Number.isFinite(Date.parse(row.start_time))?escape(dates.format(new Date(row.start_time)))+" ET":"Appointment time unavailable";
   const accountLink=row.status==="confirmed"&&/^cus_[A-Za-z0-9]+$/.test(row.stripe_customer||"")?
    '<p><a href="https://dashboard.stripe.com/'+(config.live?"":"test/")+"customers/"+escape(row.stripe_customer)+'">Open saved customer in Stripe</a></p>':"";
   return "<article><h2>"+escape(states[row.status])+"</h2><p>"+when+" · "+firstLine+"</p><p>"+escape(row.first_name)+" "+escape(row.last_name)+" · "+escape(row.email)+"</p>"+accountLink+"</article>";
  }).join("");
  return reply('<p><a href="https://calendly.com/app">Open Calendly</a></p>'+
   "<p>Verify current appointment status in Calendly before collecting payment. Booking status here records the site's original confirmation.</p>"+
   (cards||"<p>No confirmed or unresolved booking requests.</p>"));
 }catch{return reply("<p>Client bookings could not be loaded.</p>",503);}
}
