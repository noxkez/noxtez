# Scaling

Static assets are CDN-cacheable. Browser-based processing keeps server CPU and bandwidth independent of most input file sizes. PostgreSQL backs stateless app instances, cursor pagination and shared rate limits.

Each connected community client currently polls a PostgreSQL room version from its SSE handler about every 1.8 seconds. The room path serializes writes in one room to preserve version consistency. Before adding high concurrency, measure the database and fan-out cost and move room notifications to a shared realtime broker or managed broadcast while keeping PostgreSQL as the durable source.

| Cost driver | Sizing input |
| --- | --- |
| CDN and server | Page requests, static assets delivered, dynamic request CPU |
| Database | Concurrent pool connections, chat writes, read amplification, retention and backups |
| Community | Concurrent connected readers, fan-out, reconnect storms |
| File storage | Community avatar size and retention; utility uploads stay local |
| Inference | Provider request count, input and output tokens, negotiated rates |
| Monitoring | Logs, traces, retention and incident response |

Use **node scripts/load-smoke.mjs** against a local instance to measure basic request throughput and latency. A local smoke test says nothing about sustainable production traffic, real-world latency or million-user capacity. Measure representative clients, geographic distribution, cache hits, room concurrency and moderation load on staging before setting capacity targets.

A previous localhost smoke run used the production build, local PGlite storage, eight concurrent clients, and 80 requests across the health check, tool directory, JSON Formatter page, and sitemap. It received 80 HTTP 200 responses, with a median of 158 ms, a 95th percentile of 838 ms, and 35 requests per second over this short run.

