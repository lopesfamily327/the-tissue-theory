# Sandbox connection check
Branch only. Enable Cloudflare Access on preview deployments before testing. Do not merge into main.
Pages project root must be repository root; output remains Tissue_Theory_Coming_Soon. If build command is empty and Functions are not built, use exit 0. Verify existing settings first.
Open the branch preview URL from Cloudflare deployments and append /api/sandbox-check. Expect Stripe sandbox: connected and Database tables: 4/4. No secrets or customer records returned. No card collection or booking writes implemented here.
Next stage: authenticated sandbox-only setup-mode Checkout, durable operation identity and server verification; validate Calendly plan and booking permissions.