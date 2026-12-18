import { defineConfig,devices } from "@playwright/test";
const port = Number(process.env.E2E_PORT || 3378);
const origin = "http://127.0.0.1:" + port;
const authPort = port + 1;
const authOrigin = "http://127.0.0.1:" + authPort;

export default defineConfig({
  testDir:"./tests/e2e",
  timeout:90_000,
  expect:{timeout:11_000},
  fullyParallel:false,
  workers:1,
  use:{
    ...devices["Desktop Chrome"],baseURL:origin,
    channel:process.env.E2E_BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined),
    screenshot:"only-on-failure",trace:"retain-on-failure",acceptDownloads:true
  },
  webServer:[{command:"node tests/fixtures/supabase-auth.mjs "+authPort,url:authOrigin+"/health",reuseExistingServer:false},{
    command:"node node_modules/next/dist/bin/next " + (process.env.E2E_PRODUCTION === "1" ? "start" : "dev --webpack") + " -H 127.0.0.1 -p " + port,
    url:origin+"/api/health",timeout:120_000,reuseExistingServer:false,
    env:{
      CONTACT_EMAIL:"sponsors@example.test",CONTACT_LINKEDIN_URL:"https://www.linkedin.com/company/example",
      SITE_URL:origin, NOXTEZ_LOCAL_DB:"1",NOXTEZ_LOCAL_DB_DIR:"memory://",
      DATABASE_URL:"", SUPABASE_URL:authOrigin,SUPABASE_PUBLISHABLE_KEY:"sb_publishable_noxtez_test",OWNER_SUPABASE_USER_ID:"f947929f-72ae-4bcf-b2bf-98b1d6acc888",OWNER_MFA_ENROLLMENT:"0",OWNER_PASSWORD_ONLY:process.env.E2E_OWNER_PASSWORD_ONLY==="1"?"1":"0",
      TEZ_API_KEY:"",TEZ_API_BASE:"",TEZ_MODEL:"",TEZ_PROVIDERS_JSON:"",TEZ_GENERAL:"0",TEZ_ENABLED:"1",NEXT_TELEMETRY_DISABLED:"1"
    }
  }]
});

