# The Tissue Theory booking readiness

Development target is the owner-only `booking-sandbox` Cloudflare Pages preview. The production branch and the four massage event types require a separate launch decision.

## December 11 sandbox handoff

Start with the owner-only /book-readiness, /book and /book-desk routes. The older /api rehearsal and payment tools have separate records. Treat their results as component tests. See [production-release.md](production-release.md) for configuration and rollback.

The four real event types were read while inactive. The automated tests use a snapshot of their enabled question definitions with fictional answers and every offered enhancement. The hidden test calendars use one general preparation question. Check its actual answer on the resulting invitee before signing off.

## Earlier rehearsal tools

1. Open the preview deployment in Cloudflare, confirm its Git SHA and that Cloudflare Access challenges a signed-out browser. Check that the production URL exposes no booking form or private Business Desk data.
2. As owner, open `/api/owner-access-check`, `/api/sandbox-check` and `/api/availability-check`. Verify the four expected durations (60, 75, 90, 105 minutes) and record the outcome for each inactive type. The separate 15-minute event tests actual Calendly availability. Its results are for that event only.
3. In `/api/reserve-preview`, select the four duration combinations, check all enhancements and the session summary, and test at a narrow mobile width with keyboard navigation. For one fictional rehearsal complete Stripe-hosted Checkout with a Stripe test card. Confirm the setup succeeded, $0 was due and no PaymentIntent or charge was created. Refresh the return page and confirm the same record appears in the reservation ledger.
4. Open two owner browser sessions. Submit overlapping simulated times with different durations. Expect one hold and a conflict. Try adjacent appointments and an abandoned Checkout after the hold expires. A checkout may stay open up to 45 minutes and a pending hold blocks overlaps for one hour from creation.
5. With an approved test calendar and controlled mailboxes, exercise the internal technical appointment only. Verify both invitee and host delivery, message details, Eastern time, duplicate prevention, cancellation and linked reschedules. The existing event uses the business inbox for the invitee; a separate controlled recipient is needed to verify distinct client and business delivery. Do not test with actual clients.
6. In Business Desk, verify calendar status and Stripe test reports. Review a saved card and submit one explicit sandbox test payment against the internal technical booking. Repeat the same submission and verify only one Stripe PaymentIntent and one local payment record. Review first late cancellation and repeat no-show examples. The reservation ledger can persist a review for verified canceled rehearsals. Fees require a separate decision.

CI checks JavaScript syntax, duration and price mapping, provider availability filtering, private-route gates, and the SQLite reservation hold statement. Run with Node 22 and Python 3:

```sh
node --experimental-default-type=module --test booking-development/*.test.mjs booking-development/test.mjs
```

## Remaining launch gates

- Use the isolated hidden rehearsal calendars for the two remaining durations once Calendly permits writes. Check for earlier successful requests before choosing fresh times. Disable each test calendar after the trial.
- Complete /book from service selection through confirmed appointment and verify both inboxes and /book-desk. A saved card alone must never schedule an appointment. Test a repeated confirmation and delayed or ambiguous provider responses.
- Verify cancellation and rescheduling synchronization. Resolve stuck submissions and provider changes before relying on Desk totals. Review hosted checkout and mobile recovery.
- Connect confirmed full-duration appointments to owner checkout and persisted cancellation review. Verify client history, first-incident waiver, fee calculation and manual approval. Demonstrate no duplicate or competing session and cancellation payments. Reconcile Stripe totals with appointment records and document refund and dispute handling.
- Review least-privilege access, log redaction, data retention and production environment isolation. Rehearsal records have fictional identity only. Record Stripe and Calendly test results without card details or health information.
- Collect explicit launch approval before enabling real services, live credentials or production booking. Keep the coming-soon site as the rollback target, and pause booking if reconciliation or notifications fail.

## Launch rehearsal status

| Milestone | Evidence |
| --- | --- |
| 60 and 105 minutes | Confirmed in the earlier owner rehearsal. The 60-minute rehearsal verified both confirmation inboxes and one $100 Stripe Sandbox checkout. |
| 75 and 90 minutes | Confirmed through the current client route on December 11. Both saved a Stripe Sandbox card with $0 due. Calendly recorded the exact durations and intake answers, including Assisted Stretching on the 75-minute visit. |
| Booking to Business Desk | Both current appointments appeared in the deployed Desk. The Desk verified the 90-minute booking with Calendly and prevented checkout before its end. Both hidden event types were turned off after the tests. |
| Mobile | Client form passed at 320, 375 and 414 CSS pixels with mocked availability. Owner completed the hosted Stripe Sandbox return, resume and card-save flow on a phone on December 11. The test stopped at the $0 card setup confirmation. |

- [x] Owner confirmed receipt of both the client confirmation and the business notification for the current rehearsal.
- [x] Verify hosted Stripe card setup and return recovery on mobile.
- [ ] Complete one test checkout on the 90-minute booking after noon Eastern on December 16. Verify the report, duplicate prevention and refund refresh against Stripe Sandbox.
- [ ] Verify production configuration and the rollback target on the approved release. Keep public booking closed until explicitly approved.

## Client Desk settlement checks

Apply the updated client-booking-schema.sql to the isolated target database before enabling this build. Owner preview creates the new outcomes table automatically. Verify /book-readiness first.

In /book-desk, inspect a confirmed booking. The server checks Calendly again at save time. A reschedule, ambiguous response or missing host match requires manual follow-up. A completed time slot alone does not prove attendance. Confirm attendance and money received separately before entering a full-price check or Venmo receipt. A saved entry is final in this interface. Check prior Stripe transactions and any external records to avoid duplicate collection.

For a verified late cancellation or recorded no-show, check history manually before choosing first waiver or repeat review. Review amounts are unpaid estimates. No money moves. The Desk shows gross check and Venmo receipts, verified Stripe card payments and recorded Stripe refunds. Use Refresh Stripe status on a booking after Stripe activity, then reconcile with provider reports before closing the books. The Desk covers transactions recorded through the current booking flow. Reconcile legacy rehearsal payments, external Stripe charges, disputes, manual refunds, processing fees and corrections separately. Rehearse with fictional records. Verify a changed appointment blocks a stale submission and that replay does not increase the total.

For a completed fictional visit, confirm attendance and card authorization in the Desk before submitting a Stripe Sandbox payment. Try the old form again and verify it cannot submit a second payment or add a manual receipt. For an uncertain card payment, use Refresh Stripe status. The review stays locked until payment is verified. Check Stripe before accepting any alternative payment. Issue refunds in Stripe and refresh the booking to verify the new balance.

Business Desk reports support all time, this week and this month in Eastern time. The week begins Monday. Check and Venmo totals use the receipt entry date. Stripe totals use the original charge date, with any refunds reported against that same charge. Refresh older payments to record the original charge date before using the period filters.
