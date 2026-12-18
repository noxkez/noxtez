import {expect,test} from "@playwright/test";

const email="owner@example.test",password="synthetic-password-owner-test",passwordOnly=process.env.E2E_OWNER_PASSWORD_ONLY==="1";
test("owner API requires TOTP unless password-only is enabled and always requires the configured owner",async({page,request,baseURL})=>{
  const login=(data:Record<string,unknown>)=>request.post("/api/owner",{data:{action:"login",...data},headers:{Origin:baseURL!}});
  const wrong=await login({email:"other@example.test",password,...(!passwordOnly?{code:"123456"}:{})});
  expect(wrong.status()).toBe(401);
  if(!passwordOnly){
    expect((await login({email,password})).status()).toBe(400);
    expect((await request.get("/api/owner")).status()).toBe(403);
    await page.goto("/owner");
    await expect(page.getByLabel("Authenticator code")).toBeVisible();
    return;
  }
  expect((await request.post("/api/owner",{data:{action:"enroll",email,password},headers:{Origin:baseURL!}})).status()).toBe(404);
  await page.goto("/owner");
  await expect(page.getByLabel("Authenticator code")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Set up authenticator"})).toHaveCount(0);
  await page.getByLabel("Owner email").fill(email);
  await page.getByLabel("Password",{exact:true}).fill(password);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("navigation",{name:"Owner sections"})).toBeVisible();
  expect((await page.request.get("/api/owner")).status()).toBe(200);
  const cookie=(await page.context().cookies()).find(item=>item.name==="noxtez_owner_v2");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");
  const remaining=(cookie?.expires??0)-Date.now()/1000;
  expect(remaining).toBeGreaterThan(3500);
  expect(remaining).toBeLessThanOrEqual(3601);
  await page.getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Owner sign-in"})).toBeVisible();
  expect((await page.request.get("/api/owner")).status()).toBe(403);
});
