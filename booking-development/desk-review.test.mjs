import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {inspectVisit,resolution,recordSQL} from "../functions/_shared/desk-review.js";

const event="https://api.calendly.com/scheduled_events/fixture";
const person=event+"/invitees/fictional";
const row={calendly_event:event,calendly_invitee:person,status:"confirmed",service_code:"signature",email:"client@example.com",start_time:"2030-01-02T15:00:00Z",end_time:"2030-01-02T16:00:00Z"};
const config={owner:"owner",calendarToken:"fixture",ids:{signature:"test"}};
test("owner review verifies both Calendly records and refuses ambiguous checkout",async t=>{
 const meeting={uri:event,event_memberships:[{user:"owner"}],event_type:"https://api.calendly.com/event_types/test",status:"active",start_time:row.start_time,end_time:row.end_time};
 const invitee={uri:person,event,email:row.email,status:"active",no_show:null};
 const get=t.mock.method(globalThis,"fetch",async (url,options)=>{
  assert.equal(options.redirect,"manual");
  assert.equal(options.method,undefined);
  assert.ok([event,person].includes(url));
  return Response.json({resource:url===event?meeting:invitee});
 });
 const inspect=()=>inspectVisit(config,row,Date.parse(row.end_time));
 assert.equal(await inspectVisit(config,row,0),"upcoming");
 assert.equal(await inspect(),"ended");
 invitee.no_show={uri:"test"};
 assert.equal(await inspect(),"no_show");
 invitee.no_show=null;
 meeting.status=invitee.status="canceled";
 invitee.cancellation={canceler_type:"invitee",created_at:"2030-01-01T15:00:00Z"};
 assert.equal(await inspect(),"timely_cancel");
 invitee.cancellation.created_at="2030-01-01T15:00:01Z";
 assert.equal(await inspect(),"late_cancel");
 invitee.cancellation.canceler_type="host";
 assert.equal(await inspect(),"manual");
 invitee.rescheduled=true;
 assert.equal(await inspect(),"rescheduled");
 invitee.email="other@example.com";
 await assert.rejects(inspect,/mismatch/);
 const count=get.mock.callCount();
 await assert.rejects(inspectVisit(config,{...row,calendly_invitee:person+"/../../wrong"}));
 assert.equal(get.mock.callCount(),count);
 get.mock.mockImplementation(async()=>new Response(null,{status:429}));
 await assert.rejects(inspect,/unavailable/);
});

test("fees require history and cannot be saved as receipts",()=>{
 assert.equal(resolution(row,"upcoming","check"),null);
 assert.equal(resolution(row,"rescheduled","venmo"),null);
 assert.equal(resolution(row,"no_show","check"),null);
 assert.equal(resolution(row,"late_cancel","unknown"),null);
 assert.deepEqual(resolution(row,"no_show","first"),{decision:"waive",cents:0});
 assert.deepEqual(resolution(row,"late_cancel","repeat"),{decision:"review_fee",cents:5000});
 assert.deepEqual(resolution(row,"ended","venmo"),{decision:"venmo",cents:10000});
});

test("SQLite allows only one outcome per confirmed appointment and excludes fees from gross",()=>{
 const db=new DatabaseSync(":memory:");
 db.exec(readFileSync(new URL("./client-booking-schema.sql",import.meta.url),"utf8"));
 const insert=db.prepare("INSERT INTO client_booking_requests(id,service_code,start_time,end_time,first_name,last_name,email,phone,first_visit,consent_version,created_at,hold_until,calendly_event,calendly_invitee,status) VALUES (?,'signature',?,?,'Test','Client',?,'2025550142','yes','test',0,1,?,?,?)");
 const save=db.prepare(recordSQL);
 for(const id of ["a","b","c"]){
  insert.run(id,row.start_time,row.end_time,row.email,event+id,person+id,id==="c"?"pending":"confirmed");
  const record=(state,decision,cents)=>save.run(state,decision,cents,1,id,event+id,person+id,"signature").changes;
  if(id==="a")assert.equal(record("ended","check",10000),1);
  if(id==="b")assert.equal(record("late_cancel","review_fee",5000),1);
  assert.equal(record("ended","venmo",10000),0);
 }
 assert.equal(db.prepare("SELECT SUM(cents) AS total FROM client_booking_outcomes WHERE decision IN ('check','venmo')").get().total,10000);
 db.close();
});

test("interrupted Stripe request reconciles to one charge and tracks a partial refund",async t=>{
 const {collectCard,refreshCard}=await import("../functions/_shared/desk-stripe.js");
 const sql=new DatabaseSync(":memory:");
 t.after(()=>sql.close());
 sql.exec(readFileSync(new URL("./client-booking-schema.sql",import.meta.url),"utf8"));
 const visit={...row,id:"booking",stripe_setup:"seti_test",stripe_customer:"cus_test",payment_amount:10000};
 sql.prepare(`INSERT INTO client_booking_requests
  (id,service_code,start_time,end_time,first_name,last_name,email,phone,first_visit,consent_version,
  created_at,hold_until,calendly_event,calendly_invitee,status,stripe_setup,stripe_customer)
  VALUES (?,'signature',?,?,'Test','Client',?,'2025550142','yes','test',0,1,?,?,'confirmed',?,?)`)
  .run(visit.id,row.start_time,row.end_time,row.email,event,person,visit.stripe_setup,visit.stripe_customer);
 const db={prepare(query){
  const stmt=sql.prepare(query);
  return {bind:(...args)=>({
   run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args),
  })};
 }};
 const settings={db,live:false,stripeKey:"sk_test_fixture"};
 const intent={id:"pi_test",livemode:false,customer:visit.stripe_customer,payment_method:"pm_test",currency:"usd",
  amount:10000,amount_received:10000,status:"succeeded",latest_charge:"ch_test",
  metadata:{purpose:"tissue-theory-session-payment",booking_id:visit.id}};
 let writes=0,refund=0,wrongMode=false;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  assert.equal(new URL(url).origin,"https://api.stripe.com");
  if(url.endsWith("/setup_intents/seti_test"))return Response.json({
   id:visit.stripe_setup,customer:visit.stripe_customer,status:"succeeded",livemode:wrongMode,
   payment_method:"pm_test",metadata:{booking_id:visit.id},
  });
  if(url.endsWith("/payment_methods/pm_test"))return Response.json({id:"pm_test",customer:visit.stripe_customer,type:"card",livemode:false});
  if(url.includes("payment_intents?"))return Response.json({data:writes?[intent]:[],has_more:false});
  if(url.endsWith("/payment_intents")&&options.method==="POST"){
   assert.equal(options.headers["Idempotency-Key"],"tt-desk-session-booking");
   assert.equal(options.body.get("amount"),"10000");
   assert.equal(options.body.get("off_session"),"true");
   writes++;
   throw Error("Connection interrupted after Stripe accepted");
  }
  if(url.endsWith("/payment_intents/pi_test"))return Response.json(intent);
  assert.ok(url.endsWith("/charges/ch_test"));
  return Response.json({id:"ch_test",payment_intent:intent.id,livemode:false,customer:visit.stripe_customer,
   paid:true,currency:"usd",amount_captured:10000,amount_refunded:refund,created:1578009600});
 });
 wrongMode=true;
 assert.equal(await collectCard(settings,visit,"10000"),"ineligible");
 wrongMode=false;
 const results=await Promise.all([collectCard(settings,visit,"10000"),collectCard(settings,visit,"10000")]);
 assert.equal(results.filter(result=>result==="submitted").length,1);
 assert.equal(writes,1);
 assert.equal(sql.prepare("SELECT state FROM client_booking_payments").get().state,"review");
 assert.equal(sql.prepare(recordSQL).run("ended","check",10000,1,visit.id,event,person,"signature").changes,0);
 assert.equal(await refreshCard(settings,visit),true);
 refund=2500;
 assert.equal(await refreshCard(settings,{...visit,intent_id:"pi_test"}),true);
 const saved=sql.prepare("SELECT state,amount,refunded,intent_id FROM client_booking_payments").get();
 assert.deepEqual({...saved},{state:"paid",amount:10000,refunded:2500,intent_id:"pi_test"});
 const {deskTotals}=await import("../functions/_shared/desk-period.js");
 const chargeDate=1578009600000;
 assert.deepEqual({...((await deskTotals(db,{start:chargeDate,end:chargeDate+1}))[1])},{gross:10000,refunds:2500,pending:0});
 assert.equal((await deskTotals(db,{start:chargeDate-1,end:chargeDate}))[1].gross,0);

 assert.equal(await collectCard(settings,visit,"10000"),"ineligible");
 assert.equal(writes,1);
});

test("reporting periods use Eastern calendar boundaries across daylight saving",async()=>{
 const {deskPeriod}=await import("../functions/_shared/desk-period.js");
 const week=deskPeriod("week",new Date("2026-03-08T19:00:00Z"));
 assert.equal(new Date(week.start).toISOString(),"2026-03-02T05:00:00.000Z");
 assert.equal(new Date(week.end).toISOString(),"2026-03-09T04:00:00.000Z");
 const month=deskPeriod("month",new Date("2027-01-01T03:00:00Z"));
 assert.equal(new Date(month.start).toISOString(),"2026-12-01T05:00:00.000Z");
 assert.equal(new Date(month.end).toISOString(),"2027-01-01T05:00:00.000Z");
 assert.equal(deskPeriod("unknown").value,"all");
});
