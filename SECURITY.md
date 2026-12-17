# Security

## Controls

- Guest credentials use high-entropy opaque tokens and distinct HttpOnly, SameSite cookies. The database stores token digests. HTTPS enables Secure cookies.
- Owner authentication requires a high-entropy access key, a TOTP code, and a server-side session. Accepted TOTP steps cannot be replayed.
- Mutations require the configured same origin, validate payloads, and check server-side access. Session expiry and rate limits are enforced server-side.
- Application tables live in a separate PostgreSQL schema with row-level security and backend-only grants. The runtime connection must use a dedicated role that inherits the backend grants.
- Community content is rendered as text. Tez drops raw HTML and image elements and renders model links as text. Sponsor redirects use validated HTTPS destinations. Sponsor logos are served as bounded inline JPEGs.
- General inference runs with a bounded body, recent context, output size, provider timeout and daily request allowance. Provider secrets and prompts are excluded from owner API responses.
- Private utility inputs and output artifacts stay in the browser. The explicit profile-picture form is a community upload. Community profile and chat data are public by design.

## Operating limits

Configure a trusted reverse proxy that replaces the client-IP header before enabling per-address buckets. The default uses a shared bucket for actions without an authenticated identity. Test the ingress, HTTPS redirects, CSP, TLS and owner credentials on staging. Review your host logs, backup retention, and provider data-processing terms before accepting public traffic.

Private rooms and direct messages are on the roadmap. The current schema and UI expose only public rooms.

Report security issues to the site operator using the configured contact address.

## Owner setup on loopback

For the local database only, an HTTP origin on localhost or 127.0.0.1 may also use the other loopback hostname on the configured port if the incoming Host agrees with that origin. Cross-site requests are denied. Hosted deployments should disable local mode and set the exact HTTPS site URL. The local pairing script renders the authenticator provisioning QR only in an interactive terminal. Protect that QR like the authenticator secret. No provisioning endpoint is exposed.
