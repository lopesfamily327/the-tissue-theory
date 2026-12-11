import {services} from "./service-catalog.js";

const purpose = "tissue-theory-session-payment";
const customerId = value => /^cus_[A-Za-z0-9]+$/.test(value || "");
const intentId = value => /^pi_[A-Za-z0-9]+$/.test(value || "");

export const paymentSchema = `CREATE TABLE IF NOT EXISTS client_booking_payments (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_requests(id),
 amount INTEGER NOT NULL CHECK(amount>0),
 intent_id TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN ('submitting','review','paid')),
 refunded INTEGER NOT NULL DEFAULT 0 CHECK(refunded BETWEEN 0 AND amount),
 checked_at INTEGER NOT NULL
)`;

async function stripe(config,path,params,key){
 const response=await fetch("https://api.stripe.com/v1/"+path,{
  method:params?"POST":"GET",redirect:"manual",
  headers:{Authorization:"Bearer "+config.stripeKey,...(params?{
   "Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":key
  }:{})},
  body:params?new URLSearchParams(params):undefined,
 });
 const data=await response.json();
 if(params)return response.ok?data:data.error?.payment_intent;
 if(!response.ok)throw Error("Stripe read unavailable");
 return data;
}

function matches(config,row,intent,amount){
 return intent?.livemode===config.live&&intentId(intent.id)&&intent.customer===row.stripe_customer&&
  intent.currency==="usd"&&intent.amount===amount&&intent.metadata?.purpose===purpose&&intent.metadata?.booking_id===row.id;
}

export const lockPaymentSQL = `INSERT OR IGNORE INTO client_booking_payments (booking_id,amount,state,checked_at)
 SELECT id,?,'submitting',? FROM client_booking_requests
 WHERE id=? AND status='confirmed' AND stripe_setup=? AND stripe_customer=? AND service_code=?
 AND NOT EXISTS (SELECT 1 FROM client_booking_outcomes WHERE booking_id=client_booking_requests.id)`;

export async function collectCard(config,row,quotedPrice){
 const amount=services[row.service_code]?.cents;
 if(!amount||quotedPrice!==String(amount)||!customerId(row.stripe_customer)||!/^seti_[A-Za-z0-9]+$/.test(row.stripe_setup||""))
  return "ineligible";
 const setup=await stripe(config,"setup_intents/"+row.stripe_setup);
 if(setup.livemode!==config.live||setup.id!==row.stripe_setup||setup.status!=="succeeded"||
  setup.customer!==row.stripe_customer||setup.metadata?.booking_id!==row.id||!/^pm_[A-Za-z0-9]+$/.test(setup.payment_method||""))
  return "ineligible";
 const method=await stripe(config,"payment_methods/"+setup.payment_method);
 if(method.livemode!==config.live||method.id!==setup.payment_method||method.customer!==row.stripe_customer||method.type!=="card")
  return "ineligible";
 const query=new URLSearchParams({customer:row.stripe_customer,limit:"1"});
 const existing=await stripe(config,"payment_intents?"+query);
 if(existing.has_more!==false||!Array.isArray(existing.data)||existing.data.length)return "ineligible";
 const lock=await config.db.prepare(lockPaymentSQL)
  .bind(amount,Date.now(),row.id,row.stripe_setup,row.stripe_customer,row.service_code).run();
 if(lock.meta?.changes!==1)return "locked";
 try{
  const intent=await stripe(config,"payment_intents",{
   amount:String(amount),currency:"usd",customer:row.stripe_customer,payment_method:method.id,confirm:"true",off_session:"true",
   description:config.live?"The Tissue Theory session":"The Tissue Theory sandbox session",
   "metadata[purpose]":purpose,"metadata[booking_id]":row.id,
  },"tt-desk-session-"+row.id);
  if(matches(config,row,intent,amount)&&intent.payment_method===method.id){
   await config.db.prepare("UPDATE client_booking_payments SET intent_id=? WHERE booking_id=? AND (intent_id IS NULL OR intent_id=?)")
    .bind(intent.id,row.id,intent.id).run();
  }
 }catch{
  // Stripe may have accepted the request. Keep the lock and reconcile by booking ID.
 }
 await config.db.prepare("UPDATE client_booking_payments SET state='review' WHERE booking_id=? AND state='submitting'").bind(row.id).run();
 return "submitted";
}

export async function refreshCard(config,row){
 if(!customerId(row.stripe_customer)||!Number.isSafeInteger(row.payment_amount))return false;
 const started=Date.now();
 let intent;
 if(intentId(row.intent_id)){
  intent=await stripe(config,"payment_intents/"+row.intent_id);
  if(intent.id!==row.intent_id)return false;
 }else{
  const query=new URLSearchParams({customer:row.stripe_customer,limit:"100"});
  const page=await stripe(config,"payment_intents?"+query);
  if(page.has_more!==false||!Array.isArray(page.data))return false;
  const candidates=page.data.filter(item=>item.metadata?.purpose===purpose&&item.metadata?.booking_id===row.id);
  if(candidates.length!==1)return false;
  [intent]=candidates;
 }
 if(!matches(config,row,intent,row.payment_amount)||intent.status!=="succeeded"||intent.amount_received!==row.payment_amount||
  !/^ch_[A-Za-z0-9]+$/.test(intent.latest_charge||""))return false;
 const charge=await stripe(config,"charges/"+intent.latest_charge);
 if(charge.id!==intent.latest_charge||charge.payment_intent!==intent.id||charge.livemode!==config.live||
  charge.customer!==row.stripe_customer||charge.currency!=="usd"||charge.paid!==true||charge.amount_captured!==row.payment_amount||
  !Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<0||charge.amount_refunded>row.payment_amount)return false;
 if(Number.isSafeInteger(charge.created)&&charge.created>0&&charge.created*1000<=started){
  await config.db.prepare("INSERT OR IGNORE INTO client_booking_card_dates (booking_id,received_at) VALUES (?,?)")
   .bind(row.id,charge.created*1000).run();
 }
 const saved=await config.db.prepare(`UPDATE client_booking_payments SET intent_id=?, state='paid', refunded=?, checked_at=?
  WHERE booking_id=? AND (intent_id IS NULL OR intent_id=?) AND checked_at<=?`)
  .bind(intent.id,charge.amount_refunded,started,row.id,intent.id,started).run();
 return saved.meta?.changes===1;
}
