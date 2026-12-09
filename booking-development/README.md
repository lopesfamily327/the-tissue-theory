# Booking integration — development only

The public Cloudflare Pages output remains Tissue_Theory_Coming_Soon. This directory is not a deployable payment system.

1. Use a separate sandbox D1 database and preview environment. Do not use production customer data during testing.
2. Apply schema.sql using the D1 console or Wrangler. Store only provider references, basic contact details and authorization metadata. Never store card numbers, CVC, or clinical notes.
3. Use Stripe-hosted Checkout in setup mode (USD card, off-session consent). Verify completed setup server-side and via signed webhooks. Bind the saved method to the correct customer and reservation.
4. Verify Calendly plan/API capabilities before selecting an enforced booking mechanism. Direct public Calendly links can bypass a website gate; do not claim enforcement until verified.
5. Require authenticated administrator access for cancellation review and charges. Enforce first qualifying occurrence waived, maximum 50% of original price, explicit authorization, idempotency, and audit history server-side. Never charge automatically from a cancellation webhook.
6. Keep sandbox and live credentials separate. Add secrets directly in Cloudflare, never in GitHub or chat. Do not deploy payment routes to production until tested and approved.
7. Test abandoned checkout, duplicate/replayed webhooks, cancellation/reschedule, failed authentication, charge failures, duplicate bookings, client identity matching and administrator authorization before launch.

Schema is a starting point, not a completed booking engine. No credentials, live charges or public booking links are included.
