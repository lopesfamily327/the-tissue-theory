import { services } from "./service-catalog.js";

const noticeHours = 24;
const qualifyingEvents = ["late_cancel", "no_show"];

export function classifyCancellation(startsAt, cancelledAt) {
 const start = Date.parse(startsAt);
 const cancelled = Date.parse(cancelledAt);
 if (!Number.isFinite(start) || !Number.isFinite(cancelled) || cancelled > start) return null;
 return start - cancelled >= noticeHours * 60 * 60 * 1000 ? "timely_cancel" : "late_cancel";
}

export function cancellationDecision(service, event, history) {
 if (!Object.hasOwn(services, service)
  || !["timely_cancel", ...qualifyingEvents].includes(event)
  || !["unknown", "first", "repeat"].includes(history)) return null;

 if (event === "timely_cancel") return { decision: "timely", cents: 0 };
 if (history === "unknown") return { decision: "verify_history", cents: 0 };
 if (history === "first") return { decision: "waive", cents: 0 };
 return { decision: "review_fee", cents: services[service].cents / 2 };
}

export const rehearsalReviewTable="internal_rehearsal_cancellation_reviews";

export async function ensureRehearsalReviewTables(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS internal_test_payments (setup_id TEXT PRIMARY KEY, amount INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('submitting','paid','review')), intent_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 await db.prepare(`CREATE TABLE IF NOT EXISTS ${rehearsalReviewTable} (
  setup_id TEXT PRIMARY KEY, occurrence TEXT NOT NULL, history TEXT NOT NULL,
  decision TEXT NOT NULL, amount_cents INTEGER NOT NULL, reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
 )`).run();
}
