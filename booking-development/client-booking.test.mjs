import assert from "node:assert/strict";
import test from "node:test";
import {onRequest} from "../functions/book.js";
import {clientBookingConfig} from "../functions/_shared/client-booking-config.js";

const origin="https://thetissuetheory.com";
const owner="https://api.calendly.com/users/00000000-0000-0000-0000-000000000001";
const calendar="00000000-0000-0000-0000-000000000060";
const env={
 CLIENT_BOOKING_MODE:"live",CLIENT_BOOKING_HOST:"thetissuetheory.com",CLIENT_BOOKING_STRIPE_KEY:"sk_live_fake",
 CLIENT_BOOKING_CALENDLY_TOKEN:"fake-token",CLIENT_BOOKING_CALENDLY_OWNER:owner,CLIENT_BOOKING_CALENDLY_LOCATION:"Test location",
 CLIENT_BOOKING_DB:{},CLIENT_BOOKING_EVENT_60:calendar,CLIENT_BOOKING_EVENT_75:"00000000-0000-0000-0000-000000000075",
 CLIENT_BOOKING_EVENT_90:"00000000-0000-0000-0000-000000000090",
 CLIENT_BOOKING_EVENT_105:"00000000-0000-0000-0000-000000000105",
};

test("client booking is closed by default and separates host, keys and databases",async()=>{
 const request=new Request(origin+"/book");
 const response=await onRequest({request,env:{}});
 assert.equal(response.status,404);
 assert.match(await response.text(),/Online booking is closed/);
 assert.ok(clientBookingConfig(request,env));
 for(const changes of [
  {CLIENT_BOOKING_MODE:""}, {CLIENT_BOOKING_HOST:"tissuetheory.com"}, {CLIENT_BOOKING_STRIPE_KEY:"sk_test_fake"},
  {DB:env.CLIENT_BOOKING_DB}, {CLIENT_BOOKING_EVENT_90:calendar},
 ])assert.equal(clientBookingConfig(request,{...env,...changes}),null);
 assert.equal(clientBookingConfig(new Request("https://booking-sandbox.the-tissue-theory.pages.dev/book"),env),null);
});

test("client flow shows slots, verifies saved card, and creates one appointment without payment",async t=>{
 const slot=new Date(Date.now()+3*86400000).toISOString();
 const eventUri="https://api.calendly.com/event_types/"+calendar;
 const scheduled="https://api.calendly.com/scheduled_events/rehearsal";
 let row=null,creates=0;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  if(url.endsWith("/users/me"))return Response.json({resource:{uri:owner}});
  if(url===eventUri)return Response.json({resource:{uri:eventUri,profile:{owner},active:true,secret:true,
   is_paid:false,duration:60,locations:[{kind:"physical",location:"Test location"}],
   custom_questions:[{enabled:true,required:true,name:"Is this your first visit?",position:4,answer_choices:["Yes","No"]}],
  }});
  if(url.includes("event_type_available_times?"))return Response.json({collection:[{status:"available",start_time:slot}]});
  if(url.endsWith("/customers"))return Response.json({livemode:true,id:"cus_fixture"});
  if(url.endsWith("/checkout/sessions")){
   assert.equal(options.body.get("mode"),"setup");
   assert.equal(options.body.has("amount"),false);
   return Response.json({livemode:true,id:"cs_live_fixture",url:"https://checkout.stripe.com/c/pay/fixture"});
  }
  if(url.endsWith("/checkout/sessions/cs_live_fixture"))return Response.json({livemode:true,id:"cs_live_fixture",mode:"setup",status:"complete",client_reference_id:row.id,customer:"cus_fixture",setup_intent:"seti_fixture"});
  if(url.endsWith("/setup_intents/seti_fixture"))return Response.json({livemode:true,id:"seti_fixture",status:"succeeded",customer:"cus_fixture",metadata:{booking_id:row.id},payment_method:"pm_fixture"});
  if(url.endsWith("/payment_methods/pm_fixture"))return Response.json({livemode:true,id:"pm_fixture",type:"card",customer:"cus_fixture"});
  assert.equal(url,"https://api.calendly.com/invitees");
  creates++;
  const body=JSON.parse(options.body);
  assert.equal(body.event_type,eventUri);
  assert.equal(body.questions_and_answers[0].answer,"Yes");
  return Response.json({resource:{status:"active",email:"fake@example.com",event:scheduled,uri:scheduled+"/invitees/test"}},{status:201});
 });
 const db={prepare(sql){
  let args;
  const stmt={bind(...values){args=values;return stmt;},first:async()=>sql.includes("sqlite_master")?null:row,run:async()=>{
   if(sql.startsWith("INSERT")){
    if(row)return {meta:{changes:0}};
    const [id,service_code,start_time,end_time,first_name,last_name,email,phone,first_visit,goal,enhancement,consent_version,created_at,hold_until]=args;
    row={id,service_code,start_time,end_time,first_name,last_name,email,phone,first_visit,goal,enhancement,consent_version,created_at,hold_until,status:"pending"};
   }else if(sql.includes("SET stripe_customer"))[row.stripe_customer,row.stripe_session]=args;
   else if(sql.includes("status='submitting',stripe_setup"))row.status="submitting";
   else if(sql.includes("status='confirmed',calendly_event"))row.status="confirmed";
   return {meta:{changes:1}};
  }};
  return stmt;
 }};
 const context={...env,CLIENT_BOOKING_DB:db};
 const formPage=await onRequest({env:context,request:new Request(origin+"/book?service=signature")});
 assert.equal(formPage.status,200);
 const cookie=formPage.headers.get("Set-Cookie").split(";")[0],id=cookie.split("=")[1];
 const post=values=>new Request(origin+"/book",{method:"POST",headers:{Origin:origin,Cookie:cookie},body:new URLSearchParams({id,...values})});
 const setup=await onRequest({env:context,request:post({first:"Test",last:"Fixture",email:"fake@example.com",phone:"202-555-0142",visit:"yes",slot,service:"signature",consent:"yes",policy:"yes"})});
 assert.equal(setup.headers.get("Location"),"https://checkout.stripe.com/c/pay/fixture");
 const resume=await onRequest({env:context,request:new Request(origin+"/book?booking="+id,{headers:{Cookie:cookie}})});
 assert.match(await resume.text(),/Card setup complete/);
 assert.equal(creates,0);
 assert.equal((await onRequest({env:context,request:post({action:"confirm"})})).status,303);
 assert.equal(creates,1);
 const replay=await onRequest({env:context,request:post({action:"confirm"})});
 assert.match(await replay.text(),/Appointment confirmed/);
 assert.equal(creates,1);
});

test("booking management refuses signed-out visitors before reading client records",async()=>{
 const {onRequestGet}=await import("../functions/book-desk.js");
 const db={prepare(){assert.fail("Anonymous request reached the booking database");}};
 const result=await onRequestGet({request:new Request(origin+"/book-desk"),env:{...env,CLIENT_BOOKING_DB:db}});
 assert.equal(result.status,403);
 assert.equal(result.headers.get("Cache-Control"),"no-store");
});

test("existing test bindings are accepted only on the exact owner preview host",()=>{
 const previewEnv={DB:{},STRIPE_SECRET_KEY:"sk_test_fixture",CALENDLY_API_TOKEN:"fixture"};
 const preview=new Request("https://booking-sandbox.the-tissue-theory.pages.dev/book");
 const config=clientBookingConfig(preview,previewEnv);
 assert.equal(config.live,false);
 assert.equal(config.db,previewEnv.DB);
 assert.equal(clientBookingConfig(new Request(origin+"/book"),previewEnv),null);
 assert.equal(clientBookingConfig(preview,{...previewEnv,STRIPE_SECRET_KEY:"sk_live_fixture"}),null);
 assert.equal(clientBookingConfig(preview,{...previewEnv,CLIENT_BOOKING_MODE:"closed"}),null);
});

test("client booking pauses before Calendly and card setup during a provider cooldown",async t=>{
 const db={prepare(sql){
  assert.match(sql,/internal_calendly_cooldown|sqlite_master/);
  return {bind(){return this;},first:async()=>sql.includes("sqlite_master")?{name:"internal_calendly_cooldown"}:{retry_at:Date.now()+3600000}};
 }};
 const url=new URL(origin+"/book?service=signature");
 const fetch=t.mock.method(globalThis,"fetch",async()=>{assert.fail("Paused booking reached a provider");});
 const result=await onRequest({request:new Request(url),env:{...env,CLIENT_BOOKING_DB:db}});
 assert.equal(result.status,503);
 assert.match(await result.text(),/Booking is temporarily paused/);
 assert.equal(fetch.mock.callCount(),0);
});
