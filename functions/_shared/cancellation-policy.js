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
