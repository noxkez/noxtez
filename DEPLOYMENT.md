# Deployment

1. Provision PostgreSQL 15 or newer. Create separate migration and runtime roles, configure TLS, and run **pnpm migrate**. See [database setup](DATABASE.md).
2. Set the environment variables from **.env.example** through your host’s secret store. Set **SITE_URL** to the exact public HTTPS origin and disable **NOXTEZ_LOCAL_DB**. If enabling the owner workspace, follow [Owner setup](OWNER_AUTH.md) for Supabase Auth, its single permitted user UUID and TOTP. Enable general AI only after verifying your model and cost limits. Run **pnpm env:check --production** before deployment.
3. Install dependencies from the lockfile, typecheck, run unit and browser tests, and build. Deploy with **pnpm start** on a Node.js host.
4. Place a TLS-enabled reverse proxy in front of the application. Cache **/_next/static/** assets at the CDN. Keep API responses, owner routes and stream responses out of shared CDN caches. Forward the original site scheme and disable buffering for SSE and inference streams.
5. Test **/api/health**, public tools, community messages across two sessions, a staged sponsor placement, unauthorized and authorized owner requests, and Tez settings. Configure structured log collection, health probes and database backup monitoring before opening public traffic.
6. Pin the previous app image and retain a tested backup. Roll back application code to that image when database changes are compatible. For incompatible migrations, restore into a separate database and verify the restoration before switching traffic.

Domain ownership, DNS configuration, a production database and hosting access are operator credentials.

The default Tez adapter uses an HTTPS Chat Completions-compatible endpoint. Set **TEZ_TOKEN_PARAMETER** to match the provider’s completion limit option, and set **TEZ_STREAM_USAGE=1** when the provider supports streaming usage reports. For multiple providers, **TEZ_PROVIDERS_JSON** maps provider IDs to **baseUrl**, **apiKey**, **models**, and optional **tokenParameter** and **streamUsage** fields. Configure these values through the server’s secret store.


## Public contact links

Set `CONTACT_EMAIL` to a public business inbox, and any of `CONTACT_GITHUB_URL`, `CONTACT_LINKEDIN_URL`, `CONTACT_INSTAGRAM_URL`, `CONTACT_YOUTUBE_URL`, `CONTACT_FACEBOOK_URL`, and `CONTACT_X_URL` to verified public project profiles. The GitHub card defaults to the verified public Noxtez repository; other unset or invalid values are hidden. Never substitute an identity or owner-login address. Free homepage ad slots open the contact page at the sponsorship section with the chosen slot in the email subject when email is configured. The public page has no inquiry form.

Set the optional Cloudflare runtime variable `BUY_ME_A_COFFEE_URL` to a verified Noxtez creator profile at `https://buymeacoffee.com/<creator>` to enable the Home and footer support buttons. Blank or invalid values leave it hidden. No payment integration or third-party script is required. The language selector currently translates core shell navigation, the search trigger, the footer, and the support dialog in English, Hindi, Telugu, Kannada, and Tamil; tool content and input are not translated or sent to a translation service.
