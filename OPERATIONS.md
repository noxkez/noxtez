# Operations

Monitor health probe failures, API latency and error rate, active stream count, database connections, transaction duration, database storage, moderation queue size, campaign metrics, and provider request failures. The owner dashboard shows community counts, audit records, and aggregate model usage. External monitoring and alerting belong in the hosting environment.

Before enabling public community access, review the moderation queue regularly and configure a cadence for scheduled maintenance. Run **scripts/maintenance.sql** with a suitably scoped database role. Its initial retention schedule is 180 days for messages, 30 days for rate buckets, and 90 days for expired campaign metrics. Align public disclosures and backups with the retention you choose.

Use encrypted database backups. Test restoration on a separate instance and verify the latest migration version, application health, chat history, and owner authentication. Revoke sessions and replace owner credentials after a suspected credential leak.


## Local owner access

Use the loopback address in **SITE_URL** for browser actions. Configure [Supabase owner sign-in](OWNER_AUTH.md) to access **/owner** in a local preview. Otherwise it returns 404 and public tools still work. Keep the local environment file private. The route smoke check accepts an unconfigured owner workspace by default; add `--require-owner` for an authenticated deployment preview.

The Sponsors section shows currently active campaigns per placement and a private inquiry queue. An inquiry never activates an ad automatically. Remove old inquiries when they are no longer needed.
