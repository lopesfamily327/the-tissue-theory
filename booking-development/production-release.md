# Client booking release

The client route is `/book`. The private owner view is `/book-desk`. The coming-soon page has no booking link. The client route is closed while its configuration is absent. Keep it closed until an owner approves live booking.

## Prepare and verify in the owner preview

- The branch preview uses the already configured test Stripe key, Calendly token and private sandbox database when no explicit booking mode is supplied. It initializes a separate client-booking table only after owner authentication. The default calendar mapping is the four hidden technical events. Owner-preview mode accepts only test Stripe keys and uses a controlled fictional invitee.
- For a dedicated preview database or alternate test events, set `CLIENT_BOOKING_MODE=owner-preview` and supply overrides for the binding, provider credentials, owner, technical location and event IDs. Keep Cloudflare Access in place for both preview routes.
- Verify each duration with actual provider availability, delivery of intake answers, separate notification delivery, booking recovery after closing Stripe, overlap rejection, replay rejection, and owner-side handling of uncertain requests. Repeat on a phone through hosted card setup.
- Plan an expiry cleanup job for abandoned holds, audit retained records and review unresolved holds with Calendly. The private owner view can release eligible review holds after a complete Calendly lookup confirms no active appointment for the invitee at that time. Confirmed and in-progress records cannot be released through this action. Run the product and data-retention checks before accepting real client data.

## Activate after explicit approval

- Configure the canonical public domain in `CLIENT_BOOKING_HOST`. In production only, bind a dedicated production D1 database, set a live Stripe secret in `CLIENT_BOOKING_STRIPE_KEY`, and map the four real hidden Calendly event IDs, office location, owner and token. Keep the mode closed during setup. Run the owner-only `/book-readiness` page on the public domain before launch. It checks the booking schema, Stripe mode, Calendly account and all four event configurations without creating an appointment or processing a payment.
- Protect `/book-desk` and `/book-readiness` with Cloudflare Access and verify that unauthenticated visitors cannot access it. Set a separate random `CLIENT_BOOKING_RATE_LIMIT_KEY` in production secret storage before enabling booking. The request budget uses short-lived, keyed hashes instead of raw IP addresses. Apply the current booking schema to install the throttle table. Configure an edge rate limit for additional protection. Review the appointment, cancellation consent and data retention copy before publication.
- Enable the real Calendly services only after approval and verify their availability, question configuration and confirmation notifications. Confirm that only the intended client workflow shares the event links.
- Set `CLIENT_BOOKING_MODE=live` only on the approved production environment once the preflight passes. Verify the correct domain redirects the home page to /brochure/ and that brochure booking buttons open /book. The live mode serves these navigation changes on the canonical host.
- Use /book-desk after the appointment to verify Calendly, confirm attendance and authorization, and collect the session price on the saved card or record an external receipt. The booking route saves the card with $0 due. Keep cancellation fee decisions separate and unpaid in the Desk. Apply the updated schema to create client_booking_payments before release.
## Pause and rollback

1. Set the production Pages variable `CLIENT_BOOKING_MODE=paused`, then deploy that configuration. Keep the last known good commit recorded before release. If a code regression prevents the pause deployment, roll back to the verified coming-soon deployment.
2. From a signed-out browser verify `/book` shows booking is closed. Verify the home page returns to coming soon. Pause the real Calendly event types if they can still accept direct bookings. Keep the existing appointments and provider records.
3. Confirm the owner can still access `/book-desk` in paused mode and a signed-out visitor cannot. Use the Desk and provider dashboards to reconcile submitted requests, saved cards and prior payments. A Stripe return during pause cannot confirm an appointment. Contact affected clients only once the outcome is known.
4. Verify the corrected deployment in the sandbox and repeat production preflight before reopening. Use `closed` if you also need to disable Desk access through the site.

## Release evidence

See [launch-readiness.md](launch-readiness.md) for verified sandbox milestones and open items. Record the approved production commit, the canonical domain, the deployment verified for rollback, and the outcome of each post-release check. Keep keys and client records outside the repository.
