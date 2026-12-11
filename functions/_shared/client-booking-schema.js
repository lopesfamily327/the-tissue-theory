import {paymentSchema} from "./desk-stripe.js";

// Apply automatically only inside the authenticated owner preview.
export async function ensurePreviewBookingSchema(config){
 if(config.live)return;
 await config.db.batch([
  config.db.prepare(`CREATE TABLE IF NOT EXISTS client_booking_requests (
 id TEXT PRIMARY KEY,
 service_code TEXT NOT NULL,
 start_time TEXT NOT NULL,
 end_time TEXT NOT NULL,
 first_name TEXT NOT NULL,
 last_name TEXT NOT NULL,
 email TEXT NOT NULL,
 phone TEXT NOT NULL,
 first_visit TEXT NOT NULL,
 goal TEXT,
 enhancement TEXT,
 consent_version TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 hold_until INTEGER NOT NULL,
 stripe_customer TEXT,
 stripe_session TEXT UNIQUE,
 stripe_setup TEXT UNIQUE,
 calendly_event TEXT UNIQUE,
 calendly_invitee TEXT UNIQUE,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','submitting','confirmed','review'))
)`),
  config.db.prepare(`CREATE TABLE IF NOT EXISTS client_booking_releases (
   booking_id TEXT PRIMARY KEY REFERENCES client_booking_requests(id), verified_at INTEGER NOT NULL
  )`),
  config.db.prepare(`CREATE INDEX IF NOT EXISTS client_booking_slots ON client_booking_requests(status,start_time,end_time,hold_until)`),
  config.db.prepare(`CREATE INDEX IF NOT EXISTS client_booking_pending_email ON client_booking_requests(email COLLATE NOCASE,status,hold_until)`),
  config.db.prepare(`CREATE TABLE IF NOT EXISTS client_booking_outcomes (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_requests(id),
 occurrence TEXT NOT NULL CHECK(occurrence IN ('ended','timely_cancel','late_cancel','no_show')),
 decision TEXT NOT NULL CHECK(decision IN ('check','venmo','timely','waive','review_fee')),
 cents INTEGER NOT NULL CHECK(cents>=0),
 recorded_at INTEGER NOT NULL
)`),
  config.db.prepare(paymentSchema),
  config.db.prepare(`CREATE TABLE IF NOT EXISTS client_booking_card_dates (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_payments(booking_id),
 received_at INTEGER NOT NULL
)`),
 ]);
}
