-- Tissue Theory: sandbox development schema, version 1.
-- Apply only to a dedicated test D1 database until reviewed.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS clients (
 id TEXT PRIMARY KEY, stripe_customer_id TEXT UNIQUE,
 email TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reservations (
 id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id),
 service_code TEXT NOT NULL CHECK(service_code IN ('signature','signature_plus','extended','extended_plus')),
 amount_cents INTEGER NOT NULL CHECK(amount_cents IN (10000,12500,14500,17000)),
 currency TEXT NOT NULL DEFAULT 'usd' CHECK(currency='usd'),
 calendly_invitee_uri TEXT UNIQUE, calendly_event_uri TEXT,
 stripe_setup_intent_id TEXT UNIQUE, stripe_payment_method_id TEXT,
 consent_version TEXT, consent_at TEXT, starts_at TEXT,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','card_saved','confirmed','completed','cancelled','expired')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((service_code='signature' AND amount_cents=10000) OR (service_code='signature_plus' AND amount_cents=12500) OR (service_code='extended' AND amount_cents=14500) OR (service_code='extended_plus' AND amount_cents=17000))
);
CREATE INDEX IF NOT EXISTS reservations_client_idx ON reservations(client_id);
CREATE TABLE IF NOT EXISTS cancellation_reviews (
 id TEXT PRIMARY KEY, reservation_id TEXT NOT NULL UNIQUE REFERENCES reservations(id),
 occurrence_type TEXT NOT NULL CHECK(occurrence_type IN ('late_cancel','no_show')),
 decision TEXT NOT NULL DEFAULT 'pending' CHECK(decision IN ('pending','waived','approved','charged','failed')),
 fee_cents INTEGER NOT NULL DEFAULT 0 CHECK(fee_cents>=0),
 stripe_payment_intent_id TEXT UNIQUE, reviewed_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS webhook_receipts (
 provider TEXT NOT NULL CHECK(provider IN ('stripe','calendly')),
 event_id TEXT NOT NULL, received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(provider,event_id)
);
