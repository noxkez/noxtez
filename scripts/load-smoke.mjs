import { performance } from "node:perf_hooks";

const base = new URL(process.env.LOAD_BASE || "http://127.0.0.1:3000");
if (!["127.0.0.1","localhost","[::1]"].includes(base.hostname)) throw new Error("This smoke tool targets a local instance.");
const total = Number(process.env.LOAD_REQUESTS || 80);
const concurrency = Number(process.env.LOAD_CONCURRENCY || 8);
if (!Number.isInteger(total) || !Number.isInteger(concurrency) || total < 1 || total > 500 || concurrency < 1 || concurrency > 20) {
  throw new Error("Use 1–500 requests and concurrency from 1–20.");
}
const times = [];
const statuses = {};
const routes = ["/api/health","/tools","/tools/json-format","/sitemap.xml"];
let sequence = 0;
const start = performance.now();
await Promise.all(Array.from({length:concurrency},async () => {
  for (;;) {
    const index = sequence++;
    if (index >= total) break;
    const begin = performance.now();
    let result = "error";
    try {
      const response = await fetch(new URL(routes[index % routes.length],base),{signal:AbortSignal.timeout(10_000)});
      await response.arrayBuffer();
      result = String(response.status);
    } catch { /* Count transport failures in the report. */ }
    statuses[result] = (statuses[result] ?? 0) + 1;
    times.push(performance.now() - begin);
  }
}));
times.sort((a,b) => a-b);
const percentile = value => Math.round(times[Math.max(0,Math.ceil(times.length*value)-1)]);
console.log(JSON.stringify({requests:total,concurrency,statuses,p50Ms:percentile(.5),p95Ms:percentile(.95),requestsPerSecond:Math.round(total*1000/(performance.now()-start))},null,2));
if (statuses["200"] !== total) process.exitCode = 1;

