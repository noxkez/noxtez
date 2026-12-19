import {expect,test} from "@playwright/test";

test("only the authenticated same-origin owner can edit public contact details",async({page,request,baseURL})=>{
  const endpoint="/api/owner";
  const example={action:"public-contact",email:"press@example.org",urls:["https://www.linkedin.com/company/example"]};
  expect((await request.post(endpoint,{data:example,headers:{Origin:baseURL!}})).status()).toBe(403);
  await page.goto("/owner");
  await page.getByLabel("Owner email",{exact:true}).fill("owner@example.test");
  await page.getByLabel("Password",{exact:true}).fill("synthetic-password-owner-test");
  const totp=page.getByLabel("Authenticator code",{exact:true});
  if(await totp.count())await totp.fill("123456");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByRole("button",{name:"Public pages",exact:true}).click();
  const form=page.getByRole("form",{name:"Public contact details"});
  await expect(form).toBeVisible();
  const before=await (await page.request.get(endpoint)).json();
  expect((await page.request.post(endpoint,{data:example,headers:{Origin:"https://elsewhere.example.org"}})).status()).toBe(403);
  try{
    await form.getByLabel("Public contact email",{exact:true}).fill(example.email);
    for(let i=before.contact.links.length;i>=1;i--)
      await form.getByRole("button",{name:"Remove contact link "+i,exact:true}).click();
    await form.getByRole("button",{name:"Add contact link",exact:true}).click();
    await form.getByLabel("Contact link 1",{exact:true}).fill(example.urls[0]);
    await form.getByRole("button",{name:"Save contact details",exact:true}).click();
    await expect(page.getByText("Change saved.",{exact:true})).toBeVisible();
    const saved=await (await page.request.get(endpoint)).json();
    expect(saved.contact).toEqual({email:example.email,links:[{url:example.urls[0],label:"LinkedIn",provider:"linkedin"}]});
    expect((await page.request.post(endpoint,{
      data:{...example,urls:["https://github.com/example"]},headers:{Origin:baseURL!},
    })).status()).toBe(400);
    await form.getByRole("button",{name:"Remove contact link 1",exact:true}).click();
    await form.getByRole("button",{name:"Save contact details",exact:true}).click();
    await expect.poll(async()=>(await (await page.request.get(endpoint)).json()).contact.links).toEqual([]);
  }finally{
    await page.request.post(endpoint,{data:{action:example.action,email:before.contact.email,urls:before.contact.links.map((link:{url:string})=>link.url)},headers:{Origin:baseURL!}});
  }
});
