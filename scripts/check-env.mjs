const env = process.env;
const production = process.argv.includes("--production");
const issues = [];
const parse = (value,label,protocols) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!protocols.includes(url.protocol)) throw new Error();
    return url;
  } catch { issues.push(label + " has an invalid URL or scheme."); return null; }
};

const site = parse(env.SITE_URL,"SITE_URL",production ? ["https:"] : ["http:","https:"]);
if (site && (site.pathname !== "/" || site.username || site.password || site.search || site.hash)) issues.push("SITE_URL must contain only the site origin.");
if (production && !site) issues.push("Set SITE_URL to the public HTTPS origin.");
const database = parse(env.DATABASE_URL,"DATABASE_URL",["postgres:","postgresql:"]);
if (production && (!database || env.NOXTEZ_LOCAL_DB === "1")) issues.push("Use a production PostgreSQL URL and disable NOXTEZ_LOCAL_DB.");
if (production && database && !["require","verify-ca","verify-full"].includes(database.searchParams.get("sslmode"))) issues.push("Set an explicit TLS sslmode on DATABASE_URL.");
if (env.OWNER_ACCESS_KEY || env.OWNER_TOTP_SECRET) {
  if ((env.OWNER_ACCESS_KEY?.length ?? 0) < 32 || !/^[A-Z2-7]{32,104}={0,6}$/u.test(env.OWNER_TOTP_SECRET ?? "")) issues.push("Set both a 32+ character owner key and a valid base32 TOTP secret.");
}
if (env.TRUSTED_CLIENT_IP_HEADER && (env.RATE_LIMIT_SECRET?.length ?? 0) < 32) issues.push("Configure a 32+ character RATE_LIMIT_SECRET with the trusted IP header.");
if (env.TEZ_API_BASE && !parse(env.TEZ_API_BASE,"TEZ_API_BASE",["https:"])) issues.push("Use an HTTPS inference endpoint.");
if (env.TEZ_GENERAL === "1" && !(env.TEZ_API_KEY && env.TEZ_API_BASE && env.TEZ_MODEL)) issues.push("Set the default Tez endpoint, credentials and allowed models to enable general AI through environment variables.");
if (env.TEZ_HARD_DAILY_CAP && (!/^[1-9]\d{0,5}$/u.test(env.TEZ_HARD_DAILY_CAP) || Number(env.TEZ_HARD_DAILY_CAP) > 100_000)) issues.push("TEZ_HARD_DAILY_CAP must be an integer from 1 to 100,000.");
if (issues.length) { for (const issue of issues) console.error(issue);process.exitCode = 1; }
else console.log("Environment configuration checks passed.");

