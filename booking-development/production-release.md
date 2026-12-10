# Client booking release

The client route is `/book`. The private owner view is `/book-desk`. The coming-soon page has no booking link. The client route is closed while its configuration is absent. Keep it closed until an owner approves live booking.

## Prepare and verify in the owner preview

- Provision a dedicated D1 database for this path and apply `client-booking-schema.sql`. Use separate database bindings in the preview and production environments. The rehearsal database used by `/api/*` is independent.
- In the preview environment only, set `CLIENT_BOOKING_MODE=owner-preview`. Supply `CLIENT_BOOKING_DB`, the Stripe test secret as `CLIENT_BOOKING_STRIPE_KEY`, `CLIENT_BOOKING_CALENDLY_TOKEN`, `CLIENT_BOOKING_CALENDLY_OWNER`, the technical location as `CLIENT_BOOKING_CALENDLY_LOCATION`, and the four hidden sandbox Calendly IDs as `CLIENT_BOOKING_EVENT_60`, `CLIENT_BOOKING_EVENT_75`, `CLIENT_BOOKING_EVENT_90`, and `CLIENT_BOOKING_EVENT_105`. The 4 event IDs must be distinct. Use Cloudflare secret storage for provider credentials.
- Retain the existing Cloudflare Access verifier settings for the protected paths. The preview accepts only test Stripe credentials and uses a controlled fictional invitee, regardless of submitted contact fields.
- Verify each duration with actual provider availability, delivery of intake answers, separate notification delivery, booking recovery after closing Stripe, overlap rejection, replay rejection, and owner-side handling of uncertain requests. Repeat on a phone through hosted card setup.
- Plan an expiry cleanup job for abandoned holds, audit retained records and review unresolved holds with Calendly before releasing them. Run the product and data-retention checks before accepting real client data.

## Activate after explicit approval

- Configure the canonical public domain in `CLIENT_BOOKING_HOST`. In production only, bind a dedicated production D1 database, set a live Stripe secret in `CLIENT_BOOKING_STRIPE_KEY`, and map the four real hidden Calendly event IDs, office location, owner and token. Keep the mode closed during setup.
- Protect `/book-desk` with Cloudflare Access and verify that unauthenticated visitors cannot access it. Configure an edge rate limit for public booking form submissions. Review the appointment, cancellation consent and data retention copy before publication.
- Enable the real Calendly services only after approval and verify their availability, question configuration and confirmation notifications. Confirm that only the intended client workflow shares the event links.
- Set `CLIENT_BOOKING_MODE=live` only on the approved production environment once the preflight passes. Verify the correct domain, confirm the existing brochure still loads, then publish the booking link.
- Start with manual post-appointment checkout. Use the private owner view to find the saved Stripe customer and verify appointment status in Calendly. No charge is initiated by the client booking route. Keep cancellation fees manual at first.
- Roll back by clearing `CLIENT_BOOKING_MODE` and removing the booking link. Preserve existing confirmed Calendly appointments and payment records and reconcile unresolved submissions with the providers.
