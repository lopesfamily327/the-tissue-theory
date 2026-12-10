import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";
import { availableStarts, services } from "../functions/_shared/service-catalog.js";
import { holdRehearsal } from "../functions/_shared/rehearsal-hold.js";
import { onRequest } from "../functions/api/_middleware.js";

test("catalog retains all four durations and prices", () => {
 assert.deepEqual(Object.values(services).map(s => [s.minutes, s.cents]),
  [[60,10000],[75,12500],[90,14500],[105,17000]]);
});

test("availability rejects malformed responses and omits invalid, duplicate and unavailable slots", () => {
 const start = Date.parse("2027-01-01T15:00Z");
 const slot = minutes => ({status:"available",start_time:new Date(start+minutes*60000).toISOString()});
 assert.deepEqual(availableStarts([slot(30),slot(0),slot(30),slot(60),slot(-1),null,
  {...slot(20),status:"unavailable"},{status:"available",start_time:"invalid"}],start,start+3600000),
  [start,start+1800000]);
 assert.throws(() => availableStarts({},start,start+3600000));
});

test("private API rejects production host, live keys and missing owner authentication", async () => {
 for (const [host,key,status] of [
  ["thetissuetheory.com","sk_test_example",404],
  ["booking-sandbox.the-tissue-theory.pages.dev","sk_live_example",404],
  ["booking-sandbox.the-tissue-theory.pages.dev","sk_test_example",403],
 ]) {
  const response = await onRequest({request:new Request("https://"+host+"/api/reserve-preview"),
   env:{STRIPE_SECRET_KEY:key},next:()=>assert.fail("Private route was reached")});
  assert.equal(response.status,status);
 }
});

test("D1 reservation statement blocks overlaps across durations and releases stale pending holds", () => {
 const source = `
import json, sqlite3, sys
data = json.load(sys.stdin)
db = sqlite3.connect(":memory:")
db.executescript(data["schema"])
def hold(id, code, cents, duration, time):
 db.execute("INSERT OR IGNORE INTO clients(id,email) VALUES (?, 'sandbox@example.com')",(id,))
 return db.execute(data["sql"],(id,id,code,cents,time,id,time,duration,time)).rowcount
assert hold("a","extended",14500,90,"2030-01-07T09:00:00-05:00") == 1
assert hold("a","extended",14500,90,"2030-01-07T09:00:00-05:00") == 0
assert hold("b","signature",10000,60,"2030-01-07T10:15:00-05:00") == 0
assert hold("c","signature",10000,60,"2030-01-07T10:30:00-05:00") == 1
db.execute("UPDATE reservations SET created_at=datetime('now','-2 hours') WHERE id='a'")
assert hold("b","signature_plus",12500,75,"2030-01-07T09:00:00-05:00") == 1
db.execute("UPDATE reservations SET status='card_saved',created_at=datetime('now','-2 hours') WHERE id='b'")
assert hold("d","signature",10000,60,"2030-01-07T09:00:00-05:00") == 0
`;
 const run = spawnSync("python3",["-c",source],{
  input:JSON.stringify({schema:readFileSync(new URL("./schema.sql",import.meta.url),"utf8"),sql:holdRehearsal}),
  encoding:"utf8",
 });
 assert.equal(run.status,0,run.stderr);
});


test("the 60-minute rehearsal is pinned to the hidden unpaid technical event", async () => {
 const { matchesRehearsalCalendar, rehearsalCalendar } = await import("../functions/_shared/internal-rehearsal-calendar.js");
 const event = {
  uri: "https://api.calendly.com/event_types/" + rehearsalCalendar.id,
  duration: 60, secret: true, is_paid: false,
  locations: [{kind:"physical",location:rehearsalCalendar.location}],
 };
 assert.equal(matchesRehearsalCalendar(event),true);
 for (const changed of [
  {secret:false},{is_paid:true},{duration:15},{uri:"https://api.calendly.com/event_types/other"},
  {locations:[]},{locations:[{kind:"physical",location:"Unexpected location"}]},
 ]) assert.equal(matchesRehearsalCalendar({...event,...changed}),false);
});


test("60-minute calendar reads only its own hidden event and stops while inactive", async (t) => {
 const { onRequestGet } = await import("../functions/api/internal-rehearsal.js");
 const { rehearsalCalendar } = await import("../functions/_shared/internal-rehearsal-calendar.js");
 const uri = "https://api.calendly.com/event_types/" + rehearsalCalendar.id;
 const requested = [];
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  requested.push(url);
  assert.equal(options.method,undefined);
  if(url.endsWith("/users/me"))return Response.json({resource:{
   uri:"https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843",
  }});
  assert.equal(url,uri);
  return Response.json({resource:{uri,duration:60,active:false,secret:true,is_paid:false}});
 });
 const response = await onRequestGet({
  request:new Request("https://booking-sandbox.the-tissue-theory.pages.dev/api/internal-rehearsal?base=signature&enhancement=",{
   headers:{"Cf-Access-Jwt-Assertion":"test middleware already verified owner"},
  }),
  env:{DB:{},CALENDLY_API_TOKEN:"test-token",STRIPE_SECRET_KEY:"sk_test_example"},
 });
 assert.equal(response.status,409);
 assert.match(await response.text(),/required hidden, active, unpaid state/);
 assert.equal(requested.length,2);
});

test("60-minute confirmation revalidates the test card and reserves at most once", async (t) => {
 const { onRequestPost } = await import("../functions/api/internal-rehearsal.js");
 const { rehearsalCalendar } = await import("../functions/_shared/internal-rehearsal-calendar.js");
 const slot = new Date(Date.now()+3*86400000).toISOString();
 const uri = "https://api.calendly.com/event_types/"+rehearsalCalendar.id;
 const metadata = {purpose:"internal-60-minute-rehearsal",slot,demo_base:"signature",demo_enhancement:"none",first_visit:"yes",demo_goal:"mobility",policy:"accepted"};
 let created = 0;
 let status = null;
 const event = "https://api.calendly.com/scheduled_events/test-event";
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  if(url.endsWith("/checkout/sessions/cs_test_rehearsal"))return Response.json({
   id:"cs_test_rehearsal",livemode:false,mode:"setup",status:"complete",setup_intent:"seti_test",customer:"cus_test",metadata,
  });
  if(url.endsWith("/setup_intents/seti_test"))return Response.json({
   id:"seti_test",livemode:false,status:"succeeded",customer:"cus_test",payment_method:"pm_test",metadata,
  });
  if(url.endsWith("/payment_methods/pm_test"))return Response.json({
   id:"pm_test",livemode:false,customer:"cus_test",type:"card",
  });
  if(url.endsWith("/users/me"))return Response.json({resource:{
   uri:"https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843",
  }});
  if(url===uri)return Response.json({resource:{
   uri,active:true,secret:true,duration:60,is_paid:false,
   locations:[{kind:"physical",location:rehearsalCalendar.location}],
   custom_questions:[{name:"Please share anything that will help prepare for our meeting.",position:0,enabled:true,required:false}],
  }});
  if(url.includes("event_type_available_times?"))return Response.json({collection:[{status:"available",start_time:slot}]});
  assert.equal(url,"https://api.calendly.com/invitees");
  assert.equal(options.method,"POST");
  const payload=JSON.parse(options.body);
  assert.equal(payload.event_type,uri);
  assert.equal(payload.start_time,slot);
  assert.match(payload.questions_and_answers[0].answer,/Goal: General mobility/);
  created++;
  return Response.json({resource:{
   status:"active",email:payload.invitee.email,event,uri:event+"/invitees/test-invitee",questions_and_answers:payload.questions_and_answers,
  }},{status:201});
 });
 const env={CALENDLY_API_TOKEN:"test-token",STRIPE_SECRET_KEY:"sk_test_example",DB:{
  prepare(sql){
   if(sql.includes("sqlite_master"))return {first:async()=>null};
   assert.match(sql,/internal_rehearsal_bookings/);
   const stmt={
    bind:()=>stmt,
    first:async()=>status&&{status},
    run:async()=>{
     if(sql.startsWith("INSERT")){status="submitting";return {meta:{changes:1}};}
     if(sql.startsWith("UPDATE"))status="confirmed";
     return {meta:{changes:1}};
    },
   };
   return stmt;
  },
 }};
 const origin="https://booking-sandbox.the-tissue-theory.pages.dev";
 const nonce="11223344-5566-4788-8899-001122334455";
 const request=()=>new Request(origin+"/api/internal-rehearsal",{
  method:"POST",headers:{Origin:origin,Cookie:"__Host-tt-rehearsal-60-csrf="+nonce,"Cf-Access-Jwt-Assertion":"owner"},
  body:new URLSearchParams({action:"confirm",session:"cs_test_rehearsal",nonce,confirm_test:"yes"}),
 });
 const response=await onRequestPost({request:request(),env});
 assert.equal(response.status,200);
 const confirmation=await response.text();
 assert.match(confirmation,/Internal test appointment confirmed/);
 assert.match(confirmation,/Calendly intake answers: verified/);
 const replay=await onRequestPost({request:request(),env});
 assert.equal(replay.status,409);
 assert.equal(created,1);
});

test("rehearsal checkout rejects canceled visits and duplicate sandbox payment attempts", async t => {
 const {onRequestPost}=await import("../functions/api/checkout-preview.js");
 const {rehearsalCalendar}=await import("../functions/_shared/internal-rehearsal-calendar.js");
 const origin="https://booking-sandbox.the-tissue-theory.pages.dev";
 const event_uri="https://api.calendly.com/scheduled_events/rehearsal";
 const invitee_uri=event_uri+"/invitees/test";
 const slot="2030-01-07T15:00:00.000Z";
 const row={setup_id:"seti_test",slot,event_uri,invitee_uri,created_at:"2026-12-10 20:00:00"};
 let canceled=true, locked=false, paymentCalls=0;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  if(url.endsWith("/setup_intents/seti_test"))return Response.json({
   id:"seti_test",status:"succeeded",livemode:false,customer:"cus_test",payment_method:"pm_test",
   metadata:{purpose:"internal-60-minute-rehearsal",slot,demo_base:"signature",demo_enhancement:"none"},
  });
  if(url.endsWith("/payment_methods/pm_test"))return Response.json({id:"pm_test",type:"card",customer:"cus_test",livemode:false});
  if(url===event_uri)return Response.json({resource:{
   uri:event_uri,event_type:"https://api.calendly.com/event_types/"+rehearsalCalendar.id,
   status:canceled?"canceled":"active",start_time:slot,end_time:"2030-01-07T16:00:00.000Z",
  }});
  if(url===invitee_uri)return Response.json({resource:{uri:invitee_uri,event:event_uri,email:"thetissuetheory@gmail.com",status:"active"}});
  assert.equal(url,"https://api.stripe.com/v1/payment_intents");
  assert.equal(options.headers["Idempotency-Key"],"tt-test-payment-seti_test");
  assert.equal(options.body.get("amount"),"10000");
  assert.equal(options.body.get("payment_method"),"pm_test");
  assert.equal(options.body.has("payment_method_types[0]"),false);
  paymentCalls++;
  return Response.json({id:"pi_test",livemode:false,customer:"cus_test",payment_method:"pm_test",
   currency:"usd",amount:10000,amount_received:10000,status:"succeeded",
   metadata:{purpose:"internal-session-payment",setup_id:"seti_test"}});
 });
 const env={STRIPE_SECRET_KEY:"sk_test_example",CALENDLY_API_TOKEN:"test-token",DB:{
  prepare(sql){
   let args;
   const stmt={
    bind:(...values)=>{args=values;return stmt;},
    first:async()=>args[0]==="internal_rehearsal_bookings"?{name:args[0]}:null,
    all:async()=>({results:[row]}),
    run:async()=>{
     if(sql.startsWith("INSERT")){
      if(locked)return {meta:{changes:0}};
      locked=true;
     }
     return {meta:{changes:1}};
    },
   };
   return stmt;
  },
 }};
 const request=()=>new Request(origin+"/api/checkout-preview",{
  method:"POST",headers:{Origin:origin,Cookie:"__Host-tt-pay-csrf=test-nonce","Cf-Access-Jwt-Assertion":"owner"},
  body:new URLSearchParams({setup:"seti_test",nonce:"test-nonce",approve:"yes",amount:"10000"}),
 });
 assert.equal((await onRequestPost({request:request(),env})).status,503);
 assert.equal(paymentCalls,0);
 canceled=false;
 assert.equal((await onRequestPost({request:request(),env})).status,303);
 assert.equal((await onRequestPost({request:request(),env})).status,409);
 assert.equal(paymentCalls,1);
});

test("each additional duration pins its own hidden event, option and booking ledger", async () => {
 const {rehearsalCalendars,matchesRehearsalCalendar}=await import("../functions/_shared/internal-rehearsal-calendar.js");
 assert.deepEqual(rehearsalCalendars.map(c=>[c.minutes,c.service]),
  [[60,"signature"],[75,"signature_plus"],[90,"extended"],[105,"extended_plus"]]);
 for(const key of ["id","table","purpose","path"])assert.equal(new Set(rehearsalCalendars.map(c=>c[key])).size,4);
 for(const calendar of rehearsalCalendars){
  const event={uri:"https://api.calendly.com/event_types/"+calendar.id,duration:calendar.minutes,
   secret:true,is_paid:false,locations:[{kind:"physical",location:calendar.location}]};
  assert.equal(matchesRehearsalCalendar(event,calendar),true);
  for(const other of rehearsalCalendars.filter(c=>c!==calendar)){
   assert.equal(matchesRehearsalCalendar(event,other),false);
  }
 }
});

test("unified rehearsal routes to the selected duration and sanitizes enhancement input", async () => {
 const {onRequestGet}=await import("../functions/api/booking-rehearsal.js");
 const origin="https://booking-sandbox.the-tissue-theory.pages.dev";
 const context=query=>({
  request:new Request(origin+"/api/booking-rehearsal"+query,{headers:{"Cf-Access-Jwt-Assertion":"owner"}}),
  env:{DB:{},STRIPE_SECRET_KEY:"sk_test_example",CALENDLY_API_TOKEN:"test-token"},
 });
 const home=await onRequestGet(context(""));
 const html=await home.text();
 for(const duration of [60,75,90,105])assert.match(html,new RegExp(duration+" minutes"));
 const expected=[
  ["signature","/api/internal-rehearsal","signature",""],
  ["signature_plus","/api/internal-rehearsal-75","signature","3"],
  ["extended","/api/internal-rehearsal-90","extended",""],
  ["extended_plus","/api/internal-rehearsal-105","extended","3"],
 ];
 for(const [service,path,base,enhancement] of expected){
  const response=await onRequestGet(context("?service="+service+"&enhancement=3"));
  assert.equal(response.status,303);
  const target=new URL(response.headers.get("Location"));
  assert.equal(target.origin,origin);
  assert.equal(target.pathname,path);
  assert.equal(target.searchParams.get("base"),base);
  assert.equal(target.searchParams.get("enhancement"),enhancement);
 }
 assert.equal((await onRequestGet(context("?service=extended_plus&enhancement=other"))).status,400);
});

test("cancellation policy uses elapsed 24-hour notice and waives the first qualifying event", async () => {
 const {classifyCancellation,cancellationDecision}=await import("../functions/_shared/cancellation-policy.js");
 const appointment="2030-01-07T09:00:00-05:00";
 assert.equal(classifyCancellation(appointment,"2030-01-06T09:00:00-05:00"),"timely_cancel");
 assert.equal(classifyCancellation(appointment,"2030-01-06T09:00:01-05:00"),"late_cancel");
 assert.equal(classifyCancellation(appointment,"invalid"),null);
 assert.deepEqual(cancellationDecision("signature","timely_cancel","repeat"),{decision:"timely",cents:0});
 assert.deepEqual(cancellationDecision("extended","no_show","first"),{decision:"waive",cents:0});
 assert.deepEqual(cancellationDecision("extended_plus","late_cancel","unknown"),{decision:"verify_history",cents:0});
 for(const [service,cents] of [["signature",5000],["signature_plus",6250],["extended",7250],["extended_plus",8500]]){
  assert.deepEqual(cancellationDecision(service,"no_show","repeat"),{decision:"review_fee",cents});
 }
 assert.equal(cancellationDecision("__proto__","no_show","repeat"),null);
});

test("abandoned rehearsal recovery reports incomplete setup without creating an appointment", async t => {
 const {onRequestGet}=await import("../functions/api/internal-rehearsal.js");
 const {rehearsalCalendar}=await import("../functions/_shared/internal-rehearsal-calendar.js");
 const origin="https://booking-sandbox.the-tissue-theory.pages.dev";
 const uri="https://api.calendly.com/event_types/"+rehearsalCalendar.id;
 const session="cs_test_abandoned";
 let writes=0;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  if(options.method==="POST")writes++;
  if(url.endsWith("/users/me"))return Response.json({resource:{uri:"https://api.calendly.com/users/a02cbff4-f890-486c-b68a-1a74a718b843"}});
  if(url===uri)return Response.json({resource:{uri,active:true,secret:true,duration:60,is_paid:false,
   locations:[{kind:"physical",location:rehearsalCalendar.location}]}});
  if(url.includes("event_type_available_times?"))return Response.json({collection:[]});
  assert.equal(url,"https://api.stripe.com/v1/checkout/sessions/"+session);
  return Response.json({id:session,livemode:false,mode:"setup",status:"open",metadata:{purpose:"internal-60-minute-rehearsal"}});
 });
 const request=new Request(origin+"/api/internal-rehearsal?resume=1",{
  headers:{"Cf-Access-Jwt-Assertion":"owner",Cookie:"__Host-tt-rehearsal-60-setup="+session},
 });
 const env={DB:{},STRIPE_SECRET_KEY:"sk_test_example",CALENDLY_API_TOKEN:"test-token"};
 const response=await onRequestGet({request,env});
 assert.equal(response.status,409);
 assert.match(await response.text(),/Appointment not confirmed/);
 assert.equal(writes,0);
});


test("intake maps to configured Calendly positions and blocks unknown required fields", async () => {
 const {rehearsalIntake}=await import("../functions/_shared/rehearsal-intake.js");
 const first={name:"Is this your first visit? ",position:4,enabled:true,required:true,answer_choices:["Yes","No"]};
 const enhancement={name:"Which enhancement would you prefer? ",position:7,enabled:true,required:true,answer_choices:["Head and Scalp Massage"]};
 const metadata={policy:"accepted",first_visit:"no",demo_goal:"none",demo_enhancement:"1"};
 assert.deepEqual(rehearsalIntake([first,enhancement],metadata,"sandbox@example.com"),[
  {question:first.name,position:4,answer:"No"},
  {question:enhancement.name,position:7,answer:"Head and Scalp Massage"},
 ]);
 assert.equal(rehearsalIntake([{...first,name:"Unexpected required field"}],metadata,"sandbox@example.com"),null);
 assert.equal(rehearsalIntake([first],{...metadata,policy:"missing"},"sandbox@example.com"),null);
});


test("Calendly cooldown accepts only a bounded future Retry-After", async () => {
 const {calendlyRetryAt}=await import("../functions/_shared/calendly-cooldown.js");
 const now=Date.parse("2026-12-10T20:00:00Z");
 assert.equal(calendlyRetryAt("180",now),now+180000);
 assert.equal(calendlyRetryAt("Thu, 10 Dec 2026 20:05:00 GMT",now),now+300000);
 for(const value of [null,"","0","garbage","999999999999999","Thu, 10 Dec 2026 19:55:00 GMT"]){
  assert.equal(calendlyRetryAt(value,now),null);
 }
});

test("a verified canceled rehearsal records one manual review without sending a payment", async t => {
 const {onRequestPost}=await import("../functions/api/reservation-ledger.js");
 const {rehearsalCalendar}=await import("../functions/_shared/internal-rehearsal-calendar.js");
 const origin="https://booking-sandbox.the-tissue-theory.pages.dev";
 const event_uri="https://api.calendly.com/scheduled_events/test-event";
 const invitee_uri=event_uri+"/invitees/test-invitee";
 const slot="2030-01-07T15:00:00Z";
 let stored=false;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  assert.equal(options.method,undefined);
  if(url===event_uri)return Response.json({resource:{uri:event_uri,start_time:slot,event_type:"https://api.calendly.com/event_types/"+rehearsalCalendar.id}});
  assert.equal(url,invitee_uri);
  return Response.json({resource:{uri:invitee_uri,event:event_uri,status:"canceled",email:"thetissuetheory@gmail.com",cancellation:{created_at:"2030-01-07T13:00:00Z"}}});
 });
 const env={STRIPE_SECRET_KEY:"sk_test_example",CALENDLY_API_TOKEN:"sandbox",DB:{
  prepare(sql){
   let args;
   const statement={
    bind(...values){args=values;return statement;},
    first:async()=>({slot,event_uri,invitee_uri}),
    run:async()=>{
     if(!sql.startsWith("INSERT"))return {meta:{changes:0}};
     assert.match(sql,/NOT EXISTS .*internal_test_payments/);
     assert.deepEqual(args,["seti_test","late_cancel","first","waive",0,"seti_test"]);
     if(stored)return {meta:{changes:0}};
     stored=true;
     return {meta:{changes:1}};
    },
   };
   return statement;
  },
 }};
 const request=()=>new Request(origin+"/api/reservation-ledger",{method:"POST",
  headers:{Origin:origin,Cookie:"__Host-tt-cancellation-review=nonce","Cf-Access-Jwt-Assertion":"owner"},
  body:new URLSearchParams({nonce:"nonce",setup:"seti_test",calendar:"60",history:"first"}),
 });
 assert.equal((await onRequestPost({request:request(),env})).status,303);
 assert.equal((await onRequestPost({request:request(),env})).status,409);
});
