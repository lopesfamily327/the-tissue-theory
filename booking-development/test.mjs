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
