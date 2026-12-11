-- Dedicated client-booking database. Use separate databases for preview and production.
CREATE TABLE IF NOT EXISTS client_booking_requests (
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
);
CREATE INDEX IF NOT EXISTS client_booking_slots ON client_booking_requests(status,start_time,end_time,hold_until);

CREATE TABLE IF NOT EXISTS client_booking_releases (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_requests(id),
 verified_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS client_booking_attempts (
 bucket TEXT PRIMARY KEY,
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 6),
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS client_booking_attempt_expiry ON client_booking_attempts(expires_at);
CREATE INDEX IF NOT EXISTS client_booking_pending_email ON client_booking_requests(email COLLATE NOCASE, status, hold_until);

CREATE TABLE IF NOT EXISTS client_booking_outcomes (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_requests(id),
 occurrence TEXT NOT NULL CHECK(occurrence IN ('ended','timely_cancel','late_cancel','no_show')),
 decision TEXT NOT NULL CHECK(decision IN ('check','venmo','timely','waive','review_fee')),
 cents INTEGER NOT NULL CHECK(cents>=0),
 recorded_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS client_booking_payments (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_requests(id),
 amount INTEGER NOT NULL CHECK(amount>0),
 intent_id TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN ('submitting','review','paid')),
 refunded INTEGER NOT NULL DEFAULT 0 CHECK(refunded BETWEEN 0 AND amount),
 checked_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS client_booking_card_dates (
 booking_id TEXT PRIMARY KEY REFERENCES client_booking_payments(booking_id),
 received_at INTEGER NOT NULL
);
