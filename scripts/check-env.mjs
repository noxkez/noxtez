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
if (env.SUPABASE_URL || env.SUPABASE_PUBLISHABLE_KEY || env.OWNER_SUPABASE_USER_ID || env.OWNER_MFA_ENROLLMENT === "1" || env.OWNER_PASSWORD_ONLY === "1") {
  const auth = parse(env.SUPABASE_URL,"SUPABASE_URL",["https:"]);
  if (!auth || !/^[a-z0-9]+\.supabase\.co$/.test(auth.hostname) || auth.pathname !== "/" || auth.port || auth.username || auth.password || auth.search || auth.hash)
    issues.push("Set SUPABASE_URL to the HTTPS Supabase project origin.");
  const key=env.SUPABASE_PUBLISHABLE_KEY??"";
  const isAnon=(()=>{try{return JSON.parse(Buffer.from(key.split(".")[1],"base64url").toString("utf8")).role==="anon";}catch{return false;}})();
  if(!key.startsWith("sb_publishable_")&&!isAnon)issues.push("Set SUPABASE_PUBLISHABLE_KEY to a publishable or legacy anon key. Never use a privileged key.");
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.OWNER_SUPABASE_USER_ID??""))issues.push("Set OWNER_SUPABASE_USER_ID to the owner's Auth user UUID.");
}
if (production && env.OWNER_PASSWORD_ONLY === "1") console.warn("Owner password-only mode is enabled. Use a strong unique password; remove the flag to require TOTP again.");
if (production && env.OWNER_PASSWORD_ONLY !== "1" && env.OWNER_MFA_ENROLLMENT === "1") console.warn("Owner MFA enrollment is enabled. Remove the flag after you verify the authenticator.");
if (env.TRUSTED_CLIENT_IP_HEADER && (env.RATE_LIMIT_SECRET?.length ?? 0) < 32) issues.push("Configure a 32+ character RATE_LIMIT_SECRET with the trusted IP header.");
if (env.TEZ_API_BASE && !parse(env.TEZ_API_BASE,"TEZ_API_BASE",["https:"])) issues.push("Use an HTTPS inference endpoint.");
if (env.TEZ_GENERAL === "1" && !(env.TEZ_API_KEY && env.TEZ_API_BASE && env.TEZ_MODEL)) issues.push("Set the default Tez endpoint, credentials and allowed models to enable general AI through environment variables.");
if (env.TEZ_HARD_DAILY_CAP && (!/^[1-9]\d{0,5}$/u.test(env.TEZ_HARD_DAILY_CAP) || Number(env.TEZ_HARD_DAILY_CAP) > 100_000)) issues.push("TEZ_HARD_DAILY_CAP must be an integer from 1 to 100,000.");
if (issues.length) { for (const issue of issues) console.error(issue);process.exitCode = 1; }
else console.log("Environment configuration checks passed.");

