# Client booking release

The client route is `/book`. The private owner view is `/book-desk`. The coming-soon page has no booking link. The client route is closed while its configuration is absent. Keep it closed until an owner approves live booking.

## Prepare and verify in the owner preview

- The branch preview uses the already configured test Stripe key, Calendly token and private sandbox database when no explicit booking mode is supplied. It initializes a separate client-booking table only after owner authentication. The default calendar mapping is the four hidden technical events. Owner-preview mode accepts only test Stripe keys and uses a controlled fictional invitee.
- For a dedicated preview database or alternate test events, set `CLIENT_BOOKING_MODE=owner-preview` and supply overrides for the binding, provider credentials, owner, technical location and event IDs. Keep Cloudflare Access in place for both preview routes.
- Verify each duration with actual provider availability, delivery of intake answers, separate notification delivery, booking recovery after closing Stripe, overlap rejection, replay rejection, and owner-side handling of uncertain requests. Repeat on a phone through hosted card setup.
- Plan an expiry cleanup job for abandoned holds, audit retained records and review unresolved holds with Calendly. The private owner view can release eligible review holds after a complete Calendly lookup confirms no active appointment for the invitee at that time. Confirmed and in-progress records cannot be released through this action. Run the product and data-retention checks before accepting real client data.

## Production settings to verify

Keep the production booking mode closed while staging the approved release. Enter actual secrets in Cloudflare Pages so they never appear in GitHub or the release log.

| Pages setting or binding | Expected value |
| --- | --- |
| `CLIENT_BOOKING_MODE` | `closed` while staging, `live` when approved, `paused` to stop public booking while retaining Desk access |
| `CLIENT_BOOKING_HOST` | Exact canonical site hostname, without a scheme, slash or path |
| `CLIENT_BOOKING_DB` | Dedicated production D1 binding. Apply `booking-development/client-booking-schema.sql`. |
| `CLIENT_BOOKING_STRIPE_KEY` | Production Stripe secret, entered directly in Pages |
| `CLIENT_BOOKING_RATE_LIMIT_KEY` | Independent secret, 32–128 letters, digits, underscores or hyphens |
| `CLIENT_BOOKING_CALENDLY_TOKEN` | Token for the account that owns the production events |
| `CLIENT_BOOKING_CALENDLY_OWNER` | Calendly API user URI for that owner |
| `CLIENT_BOOKING_CALENDLY_LOCATION` | Exact physical location text used on the production event types |
| `CLIENT_BOOKING_EVENT_60` and `CLIENT_BOOKING_EVENT_75` | Signature and Signature + Enhancement UUIDs, respectively |
| `CLIENT_BOOKING_EVENT_90` and `CLIENT_BOOKING_EVENT_105` | Extended and Extended + Enhancement UUIDs, respectively |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ACCESS_OWNER_EMAIL` | Access issuer URL, accepted application audience and authorized owner email |

Use the same accepted Access audience on both protected routes, `/book-readiness` and `/book-desk`. Leave `/book` accessible to clients at launch. Use the dedicated preview settings and hidden rehearsal event types on the sandbox deployment.

## Release sequence

1. Record the approved commit and the existing coming-soon deployment as the rollback target. Verify the canonical hostname and the intended redirect behavior for alternate domains.
2. While the four real events are off, use Calendly Scheduling and choose Make secret in each event menu. Verify both that the event remains off and that the menu now offers Make public. Review previously shared direct Calendly URLs before activation. Hidden events can still accept bookings from their direct links once enabled.
3. Stage the release with booking closed. While signed out, verify the home page and closed booking route. Verify the owner routes are protected. Sign in as owner and open `/book-readiness` to check the production database, Stripe mode, calendar owner, durations, location and intake questions. A correctly configured inactive event can pass this preflight while booking is closed.
4. After explicit launch approval, enable the four verified hidden Calendly event types. Check their availability and confirmation settings. Set `CLIENT_BOOKING_MODE=live` on the approved production Pages deployment.
5. Verify that the canonical home page redirects to `/brochure/`, the brochure booking buttons open `/book`, and the owner routes still require authentication. Review the four services, prices, durations, enhancement choices, times and $0 booking copy. Run the signed-in readiness check again. Use the pause procedure if a required check fails.
6. Use `/book-desk` after appointments to check attendance and payment authorization. Reconcile ambiguous outcomes in Stripe before accepting another payment. Cancellation reviews appear separately from receipts.

## Pause and rollback

1. Set the production Pages variable `CLIENT_BOOKING_MODE=paused`, then deploy that configuration. Keep the last known good commit recorded before release. If a code regression prevents the pause deployment, roll back to the verified coming-soon deployment.
2. From a signed-out browser verify `/book` shows booking is closed. Verify the home page returns to coming soon. Pause the real Calendly event types if they can still accept direct bookings. Keep the existing appointments and provider records.
3. Confirm the owner can still access `/book-desk` in paused mode and a signed-out visitor cannot. Use the Desk and provider dashboards to reconcile submitted requests, saved cards and prior payments. A Stripe return during pause cannot confirm an appointment. Contact affected clients only once the outcome is known.
4. Verify the corrected deployment in the sandbox and repeat production preflight before reopening. Use `closed` if you also need to disable Desk access through the site.

## Release evidence

See [launch-readiness.md](launch-readiness.md) for verified sandbox milestones and open items. Record the approved production commit, the canonical domain, the deployment verified for rollback, and the outcome of each post-release check. Keep keys and client records outside the repository.

## Brochure release with appointments closed

Keep `CLIENT_BOOKING_MODE=closed`. Set `SITE_BROCHURE_MODE=public` on the approved canonical Pages deployment to open the brochure. Appointment links go to `/booking-updates` and the client booking route remains closed. To restore the coming-soon page, remove the brochure flag or set it to `closed`.

For email signups, apply `booking-development/booking-updates-schema.sql` to the dedicated database and configure the existing `CLIENT_BOOKING_RATE_LIMIT_KEY` secret. Verify the closed page, signup using one fictional address, duplicate submission, and the owner-protected export at `/booking-updates?export=1`. Add that exact route to the owner Access application before launch. The export is a subscriber list for the owner. Sending the eventual opening announcement is a separate action. The site does not send a message on signup.

## Booking email and Google Sheets sync

The booking signup form writes to D1. The Google Sheet is a restricted copy for the owner and must stay restricted. Set a new independent random `BOOKING_UPDATES_SYNC_KEY` (43–128 letters, digits, underscores or hyphens) as an encrypted Cloudflare production secret and as a Google Apps Script Script Property. The endpoint returns only signup records to callers with that key. Never paste the key into source, logs or chat.

Under the business Google account, open the existing spreadsheet’s **Extensions → Apps Script**, add the code from `booking-development/booking-updates-sync.gs`, and authorize `syncBookingUpdates`. Run it once before adding a five-minute time-driven trigger as the business account. The script starts from existing D1 entries, skips fictional example.com records, and sends the business inbox one notification per imported signup under normal operation. Google quotas pause the import until a subsequent run. If an execution stops immediately after sending, check the inbox before replaying a failed run since Google does not provide an atomic email-and-sheet transaction.
