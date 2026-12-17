# Database

PostgreSQL 15 or newer is required. Apply migrations as a dedicated migration role with schema and role creation privileges. Supabase can host PostgreSQL for this application. Use a TLS database connection and a separate runtime login.

Migrations create the **noxtez** schema and a **noxtez_app** group role. Provision a runtime login using your provider’s secret-management process and grant it membership in **noxtez_app**. Keep the runtime login out of database-owner, superuser and BYPASSRLS roles. Remove direct grants to roles exposed by your Data API. Keep the **noxtez** schema out of public Data API schemas. Apply migrations with **pnpm migrate** using **MIGRATION_DATABASE_URL**.

Core relations cover identities, credential hashes, public rooms, messages and replies, reactions, blocks, reports, sponsor campaigns and daily totals, tool and category settings, rate buckets, Tez usage and owner audit events. Indexes support message cursor pagination, expiry, moderation and campaign lookups. Deleting an identity cascades through its live credentials and content. Backup copies follow the database host’s retention period.

Local PGlite uses **.data/pglite** unless configured otherwise. Use one application process with the embedded store. Network-hosted PostgreSQL supports multiple application instances.


Apply all migrations in order. Migration 0002 adds an owner-only sponsorship inbox with a backend role policy. Migration 0003 adds the timestamp used to restrict community username changes to once per seven days. Local PGlite runs the idempotent migrations at startup. Managed databases use the migration command before the new app starts.

Migration 0004 adds homepage slot numbers and requested campaign dates. The owner can set the capacity from 0 to 24. An active campaign uses an inclusive start and exclusive end in UTC. A homepage campaign cannot overlap a second enabled campaign in its slot. Active or future campaigns must be paused or moved before their slots are removed.
