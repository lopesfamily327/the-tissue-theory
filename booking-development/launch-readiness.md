# The Tissue Theory booking readiness

Development target is the owner-only `booking-sandbox` Cloudflare Pages preview. The production branch and the four massage event types require a separate launch decision.

## Consolidated sandbox verification

1. Open the preview deployment in Cloudflare, confirm its Git SHA and that Cloudflare Access challenges a signed-out browser. Check that the production URL exposes no booking form or private Business Desk data.
2. As owner, open `/api/owner-access-check`, `/api/sandbox-check` and `/api/availability-check`. Verify the four expected durations (60, 75, 90, 105 minutes) and record the outcome for each inactive type. The separate 15-minute event tests actual Calendly availability. Its results are for that event only.
3. In `/api/reserve-preview`, select the four duration combinations, check all enhancements and the session summary, and test at a narrow mobile width with keyboard navigation. For one fictional rehearsal complete Stripe-hosted Checkout with a Stripe test card. Confirm the setup succeeded, $0 was due and no PaymentIntent or charge was created. Refresh the return page and confirm the same record appears in the reservation ledger.
4. Open two owner browser sessions. Submit overlapping simulated times with different durations. Expect one hold and a conflict. Try adjacent appointments and an abandoned Checkout after the hold expires. A checkout may stay open up to 45 minutes and a pending hold blocks overlaps for one hour from creation.
5. With an approved test calendar and controlled mailboxes, exercise the internal technical appointment only. Verify both invitee and host delivery, message details, Eastern time, duplicate prevention, cancellation and linked reschedules. The existing event uses the business inbox for the invitee; a separate controlled recipient is needed to verify distinct client and business delivery. Do not test with actual clients.
6. In Business Desk, verify calendar status and Stripe test reports. Review a saved card and submit one explicit sandbox test payment against the internal technical booking. Repeat the same submission and verify only one Stripe PaymentIntent and one local payment record. Review first late cancellation and repeat no-show examples. The current calculator is advisory and does not persist decisions or collect fees.

CI checks JavaScript syntax, duration and price mapping, provider availability filtering, private-route gates, and the SQLite reservation hold statement. Run with Node 22 and Python 3:

```sh
node --experimental-default-type=module --test booking-development/test.mjs
```

## Remaining launch gates

- Provision or designate four isolated Calendly test event types for a full-duration test, with separate controlled notification recipients. Verify question positions, required fields, enhancement choices, the 24-hour policy and provider account permissions. Keep the real massage event types inactive during this work.
- Connect verified card setup to actual appointment creation with server-side slot revalidation, durable operation identity and reconciliation for uncertain Calendly responses. Add signed, deduplicated webhook processing so completion does not depend on the client returning to the site.
- Verify client and business notifications end to end, including suppression on failed attempts and duplicate callbacks.
- Connect confirmed full-duration appointments to owner checkout and persisted cancellation review. Verify client history, first-incident waiver, fee calculation and manual approval. Demonstrate no duplicate or competing session and cancellation payments. Reconcile Stripe totals with appointment records and document refund and dispute handling.
- Review least-privilege access, log redaction, data retention and production environment isolation. Rehearsal records have fictional identity only. Record Stripe and Calendly test results without card details or health information.
- Collect explicit launch approval before enabling real services, live credentials or production booking. Keep the coming-soon site as the rollback target, and pause booking if reconciliation or notifications fail.

## Launch rehearsal status

- The owner-only 60-minute workflow has been verified through Calendly, Stripe Sandbox card setup, separate notification delivery checks, and one simulated $100 checkout. The 105-minute workflow has been verified through a confirmed appointment with $0 due at booking.
- Calendly returned HTTP 429 on the 75- and 90-minute appointment writes. Keep the original attempts locked. Reconcile within Calendly and use a fresh slot if further testing is required.
- Same-browser recovery can reopen a recent sandbox setup for an hour. An incomplete setup shows that the appointment is unconfirmed. Completed setup still requires appointment confirmation; there is no automatic scheduling from the recovery page.
- The private booking page passed a touch-enabled Chromium walkthrough at 320, 375, and 414 CSS pixels with mocked Calendly availability. The session, enhancement, time, intake and consent controls fit without horizontal scrolling. This run stopped before Stripe-hosted Checkout.
- Confirm intake answer delivery in an actual Calendly rehearsal, and test hosted Stripe Checkout and recovery on mobile during the final consolidated pass. Owner-only middleware, fictional recipient addresses and test Stripe mode remain in force. Production publication requires explicit approval.
