import {expect,test} from "@playwright/test";

test("owner setup requires configured UUID and MFA; old access payload cannot sign in",async({page,request,baseURL})=>{
  const endpoint="/api/owner";
  const mutate=(data:Record<string,unknown>)=>request.post(endpoint,{data,headers:{Origin:baseURL!}});
  expect((await request.get(endpoint)).status()).toBe(403);
  expect((await mutate({action:"login",key:"legacy-secret",code:"123456"})).status()).toBe(400);
  expect((await mutate({action:"login",email:"other@example.test",password:"synthetic-password-owner-test",code:"123456"})).status()).toBe(401);
  expect((await mutate({action:"login",email:"owner@example.test",password:"synthetic-password-owner-test",code:"123455"})).status()).toBe(401);
  expect((await request.get(endpoint)).status()).toBe(403);
  await page.goto("/owner");
  await expect(page.getByRole("button",{name:"Set up authenticator"})).toHaveCount(0);
  await page.getByLabel("Owner email").fill("owner@example.test");
  await page.getByLabel("Password",{exact:true}).fill("synthetic-password-owner-test");
  await page.getByLabel("Authenticator code").fill("123456");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("navigation",{name:"Owner sections"})).toBeVisible();
  expect((await page.request.get(endpoint)).status()).toBe(200);
  await page.getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Owner sign-in"})).toBeVisible();
  expect((await page.request.get(endpoint)).status()).toBe(403);
});
