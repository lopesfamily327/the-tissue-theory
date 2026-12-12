import assert from "node:assert/strict";
import test from "node:test";
import {onRequest} from "../functions/book.js";
import {clientBookingConfig} from "../functions/_shared/client-booking-config.js";

const origin="https://thetissuetheory.com";
const owner="https://api.calendly.com/users/00000000-0000-0000-0000-000000000001";
const calendar="00000000-0000-0000-0000-000000000060";
const env={
 CLIENT_BOOKING_RATE_LIMIT_KEY:"test_only_fixture_key_not_a_real_secret",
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
  {DB:env.CLIENT_BOOKING_DB}, {CLIENT_BOOKING_EVENT_90:calendar}, {CLIENT_BOOKING_RATE_LIMIT_KEY:""},
 ])assert.equal(clientBookingConfig(request,{...env,...changes}),null);
 assert.equal(clientBookingConfig(new Request("https://booking-sandbox.the-tissue-theory.pages.dev/book"),env),null);
});

test("client flow shows slots, verifies saved card, and creates one appointment without payment",async t=>{
 const slot=new Date(Date.now()+3*86400000).toISOString();
 const eventUri="https://api.calendly.com/event_types/"+calendar;
 const scheduled="https://api.calendly.com/scheduled_events/rehearsal";
 let row=null,creates=0,checkoutState="open",checkoutUrl="https://checkout.stripe.com/c/pay/fixture";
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
  if(url.endsWith("/checkout/sessions/cs_live_fixture"))return Response.json({livemode:true,id:"cs_live_fixture",mode:"setup",status:checkoutState,url:checkoutUrl,expires_at:Math.floor(Date.now()/1000)+600,client_reference_id:row.id,customer:"cus_fixture",setup_intent:"seti_fixture"});
  if(url.endsWith("/setup_intents/seti_fixture"))return Response.json({livemode:true,id:"seti_fixture",status:"succeeded",customer:"cus_fixture",metadata:{booking_id:row.id},payment_method:"pm_fixture"});
  if(url.endsWith("/payment_methods/pm_fixture"))return Response.json({livemode:true,id:"pm_fixture",type:"card",customer:"cus_fixture"});
  assert.equal(url,"https://api.calendly.com/invitees");
  creates++;
  const body=JSON.parse(options.body);
  assert.equal(body.event_type,eventUri);
  assert.equal(body.questions_and_answers[0].answer,"Yes");
  return Response.json({resource:{status:"active",email:"fake@example.com",event:scheduled,uri:scheduled+"/invitees/test"}},{status:201});
 });
 const db={batch:async()=>[{meta:{changes:0}},{meta:{changes:1}}],prepare(sql){
  let args;
  const stmt={bind(...values){args=values;return stmt;},first:async()=>sql.includes("sqlite_master")?null:row,run:async()=>{
   if(sql.startsWith("INSERT")){
    assert.match(sql,/email=\? COLLATE NOCASE/);
    assert.equal(args.at(-2),"fake@example.com");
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
 const post=values=>new Request(origin+"/book",{method:"POST",headers:{Origin:origin,Cookie:cookie,"CF-Connecting-IP":"192.0.2.1"},body:new URLSearchParams({id,...values})});
 const setup=await onRequest({env:context,request:post({first:"Test",last:"Fixture",email:"fake@example.com",phone:"202-555-0142",visit:"yes",slot,service:"signature",consent:"yes",policy:"yes"})});
 assert.equal(setup.headers.get("Location"),"https://checkout.stripe.com/c/pay/fixture");
 const reselect=await onRequest({env:context,request:new Request(origin+"/book?service=extended&new=1",{headers:{Cookie:cookie}})});
 assert.equal(reselect.headers.get("Location"),"/book?booking="+id);
 assert.equal(reselect.headers.get("Set-Cookie"),null);
 const duplicateSetup=await onRequest({env:context,request:post({first:"Test",last:"Fixture",email:"fake@example.com",phone:"202-555-0142",visit:"yes",slot,service:"signature",consent:"yes",policy:"yes"})});
 assert.equal(duplicateSetup.headers.get("Location"),"/book?booking="+id);
 const reopen=()=>onRequest({env:context,request:new Request(origin+"/book?booking="+id,{headers:{Cookie:cookie}})});
 assert.match(await (await reopen()).text(),/Resume secure card setup/);
 assert.equal((await onRequest({env:context,request:post({action:"confirm"})})).status,409);
 const wrongBrowser=await onRequest({env:context,request:new Request(origin+"/book?booking="+id)});
 assert.equal(wrongBrowser.status,404);
 checkoutUrl="https://checkout.stripe.com.example.com/c/pay/fixture";
 assert.doesNotMatch(await (await reopen()).text(),/Resume secure card setup/);
 checkoutState="expired";
 assert.match(await (await reopen()).text(),/href="\/book\?new=1">Choose a session/);
 checkoutState="complete";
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

test("owner release keeps a hold when Calendly finds a booking or returns incomplete results",async t=>{
 const {onRequestPost}=await import("../functions/book-desk.js");
 const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const jwk=await crypto.subtle.exportKey("jwk",pair.publicKey);
 const issuer="https://fixture.cloudflareaccess.com",aud="a".repeat(64),ownerEmail="owner@example.com";
 const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
 const unsigned=encode({alg:"RS256",kid:"fixture"})+"."+encode({
  iss:issuer,aud:[aud],email:ownerEmail,type:"app",iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+900,
 });
 const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(unsigned));
 const token=unsigned+"."+Buffer.from(signature).toString("base64url");
 const id="11223344-5566-4788-8899-001122334455";
 let provider={collection:[{status:"active"}]},released=0;
 t.mock.method(globalThis,"fetch",async url=>{
  if(url===issuer+"/cdn-cgi/access/certs")return Response.json({keys:[{...jwk,kid:"fixture",alg:"RS256"}]});
  const parsed=new URL(url);
  assert.equal(parsed.origin,"https://api.calendly.com");
  assert.equal(parsed.pathname,"/scheduled_events");
  assert.equal(parsed.searchParams.get("invitee_email"),"fake@example.com");
  assert.equal(parsed.searchParams.get("status"),"active");
  return Response.json(provider);
 });
 const db={prepare(sql){
  const stmt={bind(){return stmt;},first:async()=>({id,service_code:"signature",start_time:"2030-01-07T15:00:00Z",email:"fake@example.com",status:"review",hold_until:0}),
   run:async()=>{assert.match(sql,/^INSERT OR IGNORE INTO client_booking_releases/);released++;return {meta:{changes:1}};}};
  return stmt;
 }};
 const envWithOwner={...env,CLIENT_BOOKING_DB:db,ACCESS_TEAM_DOMAIN:issuer,ACCESS_AUD:aud,ACCESS_OWNER_EMAIL:ownerEmail};
 const send=()=>onRequestPost({env:envWithOwner,request:new Request(origin+"/book-desk",{method:"POST",
  headers:{Origin:origin,Cookie:"__Host-tt-owner-booking-review=nonce","Cf-Access-Jwt-Assertion":token},
  body:new URLSearchParams({id,nonce:"nonce"}),
 })});
 assert.equal((await send()).status,409);
 provider={collection:[],pagination:{next_page_token:"next"}};
 assert.equal((await send()).status,409);
 assert.equal(released,0);
 provider={collection:[]};
 assert.equal((await send()).status,303);
 assert.equal(released,1);
});

test("release checks reject a public event or mismatched duration using the same booking validation",async ()=>{
 const {clientCalendarIssues}=await import("../functions/_shared/client-calendar.js");
 const config=clientBookingConfig(new Request(origin+"/book"),env);
 const event={uri:"https://api.calendly.com/event_types/"+calendar,profile:{owner},duration:60,active:false,
  secret:true,is_paid:false,locations:[{kind:"physical",location:"Test location"}]};
 assert.deepEqual(clientCalendarIssues(config,"signature",event),[]);
 assert.deepEqual(clientCalendarIssues(config,"signature",{...event,secret:false,duration:75}),[
  "Duration mismatch","Event is visible on the public Calendly profile",
 ]);
});

test("release checks require owner access even when booking is closed",async ()=>{
 const {onRequestGet}=await import("../functions/book-readiness.js");
 const response=await onRequestGet({request:new Request(origin+"/book-readiness"),env:{...env,CLIENT_BOOKING_MODE:"closed"}});
 assert.equal(response.status,403);
 assert.match(await response.text(),/Owner sign-in is required/);
 assert.equal(response.headers.get("Cache-Control"),"no-store");
});

test("the live booking throttle caps attempts, drops expired buckets and stores no raw IP",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const {readFileSync}=await import("node:fs");
 const {takeClientBookingAttempt}=await import("../functions/_shared/client-booking-throttle.js");
 const sqlite=new DatabaseSync(":memory:");
 try{
  sqlite.exec(readFileSync(new URL("./client-booking-schema.sql",import.meta.url),"utf8"));
  const db={
   prepare(sql){return {bind(...args){return ()=>({meta:sqlite.prepare(sql).run(...args)});}};},
   async batch(statements){return statements.map(run=>run());},
  };
  const now=Date.parse("2026-12-10T17:06:00Z"),key="independent_mock_key_for_rate_limits",ip="192.0.2.1";
  for(let index=0;index<6;index++)assert.equal((await takeClientBookingAttempt(db,key,ip,now)).ok,true);
  const denied=await takeClientBookingAttempt(db,key,ip,now);
  assert.equal(denied.ok,false);
  assert.equal(denied.retryAt,Date.parse("2026-12-10T17:15:00Z"));
  const first=sqlite.prepare("SELECT bucket,attempts FROM client_booking_attempts").get();
  assert.match(first.bucket,/^[0-9a-f]{64}$/);
  assert.equal(first.bucket.includes(ip),false);
  assert.equal(first.attempts,6);
  assert.equal((await takeClientBookingAttempt(db,key,ip,denied.retryAt)).ok,true);
  const after=sqlite.prepare("SELECT bucket,attempts FROM client_booking_attempts").all();
  assert.equal(after.length,1);
  assert.notEqual(after[0].bucket,first.bucket);
  assert.equal(after[0].attempts,1);
 }finally{sqlite.close();}
});

test("sandbox sends fictional intake while live services require an exact enhancement field",async()=>{
 const {questions}=await import("../functions/_shared/client-intake.js");
 const generic={name:"Please share anything that will help prepare for our meeting.",position:0,enabled:true};
 const row={first_visit:"no",goal:"Recovery",enhancement:"Assisted Stretching",email:"fake@example.com"};
 const event={custom_questions:[generic]};
 assert.equal(questions(event,row,false)[0].answer,"Fictional sandbox rehearsal. First visit: No. Goal: Recovery. Enhancement: Assisted Stretching. Cancellation policy accepted.");
 assert.throws(()=>questions(event,row,true),/enhancement/);
 assert.deepEqual(questions(event,{...row,enhancement:null},true),[]);
 const plus={...generic,name:"Which enhancement would you prefer? ",answer_choices:[" Assisted Stretching "]};
 assert.equal(questions({custom_questions:[plus]},row,true)[0].answer," Assisted Stretching ");
 assert.throws(()=>questions({custom_questions:[plus,plus]},row,true),/Duplicate/);
 assert.throws(()=>questions({custom_questions:[{...plus,answer_choices:["Other"]}]},row,true),/enhancement/);
});

test("all four inactive Calendly service definitions accept every applicable intake choice",async()=>{
 const {readFileSync}=await import("node:fs");
 const {questions}=await import("../functions/_shared/client-intake.js");
 const {enhancements}=await import("../functions/_shared/rehearsal-intake.js");
 const fixtures=JSON.parse(readFileSync(new URL("./calendly-questions.json",import.meta.url)));
 assert.deepEqual(fixtures.map(f=>f.duration),[60,75,90,105]);
 for(const event of fixtures){
  for(const enhancement of [75,105].includes(event.duration)?enhancements:[null]){
   const row={first_name:"Test",last_name:"Client",phone:"202-555-0142",email:"fake@example.com",first_visit:"yes",goal:"Mobility",enhancement};
   const answers=questions(event,row,true);
   assert.deepEqual(answers.map(a=>a.position),event.custom_questions.map(q=>q.position));
   assert.deepEqual(answers.map(a=>a.answer.trim()),["Test","Client",row.phone,row.email,"Yes","Mobility",
    "I have read and agree to the cancellation policy.",...(enhancement?[enhancement]:[])]);
   assert.equal(questions(event,{...row,goal:null},true).length,answers.length-1);
  }
 }
});

test("signed owner review checks for a reschedule between display and save",async t=>{
 const {onRequestPost,onRequestGet}=await import("../functions/book-desk.js");
 const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const jwk=await crypto.subtle.exportKey("jwk",pair.publicKey);
 const issuer="https://fixture.cloudflareaccess.com",aud="a".repeat(64),ownerEmail="owner@example.com";
 const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
 const unsigned=encode({alg:"RS256",kid:"fixture"})+"."+encode({
  iss:issuer,aud:[aud],email:ownerEmail,type:"app",iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+900,
 });
 const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(unsigned));
 const token=unsigned+"."+Buffer.from(signature).toString("base64url");
 const id="11223344-5566-4788-8899-001122334455";
 const {DatabaseSync}=await import("node:sqlite");
 const {readFileSync}=await import("node:fs");
 const sql=new DatabaseSync(":memory:");
 t.after(()=>sql.close());
 sql.exec(readFileSync(new URL("./client-booking-schema.sql",import.meta.url),"utf8"));
 const event="https://api.calendly.com/scheduled_events/fixture",person=event+"/invitees/fixture";
 const start="2020-01-07T15:00:00Z",end="2020-01-07T16:00:00Z";
 sql.prepare("INSERT INTO client_booking_requests(id,service_code,start_time,end_time,first_name,last_name,email,phone,first_visit,consent_version,created_at,hold_until,calendly_event,calendly_invitee,status) VALUES (?,'signature',?,?,'Test','Client','fake@example.com','2025550142','yes','test',0,1,?,?,'confirmed')").run(id,start,end,event,person);
 const db={prepare(query){
  const statement=sql.prepare(query);
  return {first:()=>statement.get(),all:()=>({results:statement.all()}),bind:(...args)=>({first:()=>statement.get(...args),run:()=>({meta:statement.run(...args)})})};
 }};
 const settings={...env,CLIENT_BOOKING_DB:db,ACCESS_TEAM_DOMAIN:issuer,ACCESS_AUD:aud,ACCESS_OWNER_EMAIL:ownerEmail};
 let moved=false;
 t.mock.method(globalThis,"fetch",async url=>{
  if(url===issuer+"/cdn-cgi/access/certs")return Response.json({keys:[{...jwk,kid:"fixture",alg:"RS256"}]});
  if(url===event)return Response.json({resource:{uri:event,event_memberships:[{user:owner}],event_type:"https://api.calendly.com/event_types/"+calendar,start_time:start,end_time:end,status:"active"}});
  assert.equal(url,person);
  return Response.json({resource:{uri:person,event,email:"fake@example.com",status:"active",no_show:null,rescheduled:moved}});
 });
 const headers={Origin:origin,"Cf-Access-Jwt-Assertion":token};
 const get=()=>onRequestGet({env:settings,request:new Request(origin+"/book-desk",{headers})});
 const list=await get();
 assert.equal(list.status,200);
 const cookie=list.headers.get("Set-Cookie").split(";")[0];
 const send=action=>onRequestPost({env:settings,request:new Request(origin+"/book-desk",{method:"POST",headers:{...headers,Cookie:cookie},
  body:new URLSearchParams({id,action,nonce:cookie.split("=")[1],choice:"venmo",verified:"yes",state:"ended"})})});
 assert.match(await (await send("inspect")).text(),/Venmo received/);
 moved=true;
 assert.equal((await send("record")).status,409);
 moved=false;
 assert.equal((await send("record")).status,303);
 assert.equal((await send("record")).status,409);
 assert.match(await (await get()).text(),/Venmo .100.00 · Total .100.00/);
});

test("pause closes public booking while preserving the protected owner desk",async()=>{
 const paused={...env,CLIENT_BOOKING_MODE:"paused"};
 const booking=new Request(origin+"/book");
 const desk=new Request(origin+"/book-desk");
 assert.equal((await onRequest({request:booking,env:paused})).status,404);
 assert.equal(clientBookingConfig(desk,paused,{ownerDesk:true}).db,env.CLIENT_BOOKING_DB);
 const {onRequestGet}=await import("../functions/book-desk.js");
 assert.equal((await onRequestGet({request:desk,env:paused})).status,403);
 assert.equal(clientBookingConfig(desk,{...paused,CLIENT_BOOKING_MODE:"closed"},{ownerDesk:true}),null);
});

test("only the configured live host maps brochure routes",async()=>{
 const {onRequest:site}=await import("../functions/_middleware.js");
 const next=async()=>new Response("Coming soon");
 const request=new Request(origin+"/");
 const assets={fetch:async req=>{assert.equal(new URL(req.url).pathname,"/brochure/");return new Response("Brochure");}};
 assert.equal(await (await site({request,env:{...env,ASSETS:assets},next})).text(),"Brochure");
 const legacy=await site({request:new Request(origin+"/brochure/about.html"),env,next});
 assert.equal(legacy.headers.get("Location"),"/about");
 assert.equal(legacy.headers.get("Cache-Control"),"no-store");
 for(const settings of [{...env,CLIENT_BOOKING_MODE:"paused"},{...env,CLIENT_BOOKING_MODE:"closed"},{...env,CLIENT_BOOKING_DB:undefined}]){
  assert.equal(await (await site({request,env:settings,next})).text(),"Coming soon");
 }
 const preview=new Request("https://booking-sandbox.the-tissue-theory.pages.dev/");
 assert.equal(await (await site({request:preview,env,next})).text(),"Coming soon");
});

test("production readiness distinguishes a staged calendar from an unsafe live configuration",async t=>{
 const {onRequestGet}=await import("../functions/book-readiness.js");
 const {readFileSync}=await import("node:fs");
 const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const jwk=await crypto.subtle.exportKey("jwk",pair.publicKey);
 const issuer="https://fixture.cloudflareaccess.com",aud="a".repeat(64),ownerEmail="owner@example.com";
 const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
 const unsigned=encode({alg:"RS256",kid:"fixture"})+"."+encode({
  iss:issuer,aud:[aud],email:ownerEmail,type:"app",iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+900,
 });
 const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(unsigned));
 const token=unsigned+"."+Buffer.from(signature).toString("base64url");
 const fixtures=JSON.parse(readFileSync(new URL("./calendly-questions.json",import.meta.url)));
 const names=["client_booking_requests","client_booking_releases","client_booking_attempts","client_booking_outcomes",
  "client_booking_payments","client_booking_card_dates"];
 const eventIds=[env.CLIENT_BOOKING_EVENT_60,env.CLIENT_BOOKING_EVENT_75,env.CLIENT_BOOKING_EVENT_90,env.CLIENT_BOOKING_EVENT_105];
 let active=false,missingQuestion=false,stripeUnavailable=false,visible=false;
 t.mock.method(globalThis,"fetch",async (url,options)=>{
  assert.equal(options?.method??"GET","GET");
  if(url===issuer+"/cdn-cgi/access/certs")return Response.json({keys:[{...jwk,kid:"fixture",alg:"RS256"}]});
  if(url.endsWith("/balance"))return stripeUnavailable?new Response(null,{status:503}):Response.json({livemode:true});
  if(url.endsWith("/users/me"))return Response.json({resource:{uri:owner}});
  const index=eventIds.indexOf(url.split("/").at(-1));
  assert.ok(index>=0);
  const fixture=fixtures[index];
  return Response.json({resource:{...fixture,uri:url,profile:{owner},active,secret:!visible,
   locations:[{kind:"physical",location:env.CLIENT_BOOKING_CALENDLY_LOCATION}],is_paid:false,
   custom_questions:missingQuestion&&index===0?fixture.custom_questions.slice(1):fixture.custom_questions,
  }});
 });
 const db={prepare(){return {all:async()=>({results:names.map(name=>({name}))})};}};
 const check=mode=>onRequestGet({request:new Request(origin+"/book-readiness",{headers:{"Cf-Access-Jwt-Assertion":token}}),
  env:{...env,CLIENT_BOOKING_MODE:mode,CLIENT_BOOKING_DB:db,ACCESS_TEAM_DOMAIN:issuer,ACCESS_AUD:aud,ACCESS_OWNER_EMAIL:ownerEmail}});
 const staged=await check("closed");
 assert.equal(staged.status,200);
 assert.match(await staged.text(),/Live booking is off/);
 const inactive=await check("live");
 assert.equal(inactive.status,503);
 assert.match(await inactive.text(),/Event is inactive/);
 active=true;
 assert.equal((await check("live")).status,200);
 missingQuestion=true;
 const missing=await check("closed");
 assert.equal(missing.status,503);
 assert.match(await missing.text(),/Booking questions are missing/);
 missingQuestion=false;
 visible=true;
 const publicEvent=await check("closed");
 assert.equal(publicEvent.status,503);
 assert.match(await publicEvent.text(),/visible on the public Calendly profile/);
 visible=false;
 stripeUnavailable=true;
 const unavailable=await check("closed");
 assert.equal(unavailable.status,503);
 assert.match(await unavailable.text(),/Stripe<\/strong>.*Could not verify/);
});

test("brochure can open independently while appointments stay closed",async()=>{
 const {onRequest:site}=await import("../functions/_middleware.js");
 const {onRequest:updates}=await import("../functions/booking-updates.js");
 const settings={...env,CLIENT_BOOKING_MODE:"closed",SITE_BROCHURE_MODE:"public"};
 const next=async()=>new Response("Coming soon");
 const asset={fetch:async req=>new Response(new URL(req.url).pathname)};
 assert.equal(await (await site({request:new Request(origin+"/"),env:{...settings,ASSETS:asset},next})).text(),"/brochure/");
 assert.equal((await onRequest({request:new Request(origin+"/book"),env:settings})).status,404);
 const updatePage=await updates({request:new Request(origin+"/booking-updates"),env:settings});
 assert.match(await updatePage.text(),/No open appointments.*Notify me when booking opens/s);
 const denied=await updates({request:new Request(origin+"/booking-updates?export=1"),env:settings});
 assert.equal(denied.status,403);
 const hidden=await updates({request:new Request(origin+"/booking-updates"),env:{...settings,SITE_BROCHURE_MODE:"closed"}});
 assert.equal(hidden.status,404);
});

test("signup stores a fictional address once, rejects cross-origin requests and keeps export private",async t=>{
 const {onRequest:updates}=await import("../functions/booking-updates.js");
 const {DatabaseSync}=await import("node:sqlite");
 const {readFileSync}=await import("node:fs");
 const sql=new DatabaseSync(":memory:");
 t.after(()=>sql.close());
 for(const file of ["client-booking-schema.sql","booking-updates-schema.sql"])
  sql.exec(readFileSync(new URL(file,import.meta.url),"utf8"));
 const db={prepare(query){return {bind:(...args)=>({run:()=>({meta:sql.prepare(query).run(...args)})})};},
  batch:async statements=>statements.map(statement=>statement.run())};
 const settings={...env,CLIENT_BOOKING_MODE:"closed",SITE_BROCHURE_MODE:"public",CLIENT_BOOKING_DB:db};
 const send=(email,source=origin)=>updates({env:settings,request:new Request(origin+"/booking-updates",{method:"POST",
  headers:{Origin:source,"CF-Connecting-IP":"192.0.2.2"},body:new URLSearchParams({email})})});
 assert.equal((await send("fixture@example.com","https://example.com")).status,403);
 assert.equal((await send("invalid")).status,400);
 assert.equal((await send("Fixture@example.com")).status,200);
 assert.equal((await send("fixture@example.com")).status,200);
 assert.equal(sql.prepare("SELECT count(*) AS count FROM booking_update_subscribers").get().count,1);
 assert.equal((await updates({env:settings,request:new Request(origin+"/booking-updates?export=1")})).status,403);
 assert.equal((await updates({env:settings,request:new Request("https://booking-sandbox.the-tissue-theory.pages.dev/booking-updates")})).status,403);
});

test("Sheets sync releases paginated signup data only to the configured business job",async()=>{
 const {onRequest:sync}=await import("../functions/booking-updates-sync.js");
 let reads=0;
 const key="k".repeat(64);
 const settings={...env,SITE_BROCHURE_MODE:"public",CLIENT_BOOKING_MODE:"closed",BOOKING_UPDATES_SYNC_KEY:key,
  CLIENT_BOOKING_DB:{prepare(sql){
   assert.match(sql,/FROM booking_update_subscribers WHERE rowid>\? ORDER BY rowid LIMIT 100/);
   reads++;
   return {bind(after){assert.equal(after,12);return {all:async()=>({results:[{id:13,email:"fixture@example.com",subscribed_at:1000}]})};}};
  }},
 };
 const request=(token,after="12",host=origin)=>new Request(host+"/booking-updates-sync?after="+after,{headers:token?{Authorization:"Bearer "+token}:{}});
 assert.equal((await sync({env:settings,request:request()})).status,404);
 assert.equal((await sync({env:settings,request:request("z".repeat(64))})).status,404);
 assert.equal((await sync({env:settings,request:request(key,"12","https://booking-sandbox.the-tissue-theory.pages.dev")})).status,404);
 assert.equal((await sync({env:settings,request:request(key,"no")})).status,400);
 assert.equal(reads,0);
 const result=await sync({env:settings,request:request(key)});
 assert.equal(result.status,200);
 assert.equal(result.headers.get("Cache-Control"),"no-store");
 assert.equal((await result.json()).signups[0].id,13);
 assert.equal(reads,1);
});
