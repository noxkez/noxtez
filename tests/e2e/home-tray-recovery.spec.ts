import { expect,test,type Page } from "@playwright/test";

const csv=(name:string,data:string)=>({name,mimeType:"text/csv",buffer:Buffer.from(data)});
const first=csv("01-recovery.csv","sku,name\n0001,Tea\n");
const second=csv("02-recovery.csv","sku,name\n0002,Coffee\n");
const unsaved=csv("03-not-saved.csv","sku,name\n0003,Water\n");
const home=(page:Page)=>page.locator(".home-file-region");
const tray=(page:Page)=>home(page).getByRole("list",{name:"Files in the tray"});
const button=(page:Page,name:string)=>home(page).getByRole("button",{name,exact:true});
async function put(page:Page,files:ReturnType<typeof csv>[]){
  await expect(home(page).getByRole("button",{name:/^(Choose files|Add more files)$/})).toBeEnabled();
  await home(page).locator('input[type="file"]').setInputFiles(files);
}

test.describe("Home file tray recovery",()=>{
  test.use({serviceWorkers:"block"});

  test("mobile tab and explicitly saved tray remain distinct, and restored files can open Workbench",async({page,context})=>{
    await page.setViewportSize({width:390,height:844});
    await page.goto("/");
    await put(page,[first,second]);
    await expect(tray(page).getByRole("listitem")).toHaveCount(2);
    const fresh=await context.newPage();
    await fresh.goto("/");
    await expect(button(fresh,"Choose files")).toBeEnabled();
    await expect(tray(fresh)).toHaveCount(0);
    await fresh.close();
    await page.reload();
    await expect(tray(page).locator("li b")).toHaveText([first.name,second.name]);
    await button(page,"Save tray in this browser").click();
    await expect(home(page).getByText("Saved the current tray in this browser.",{exact:true})).toBeVisible();
    await put(page,[unsaved]);
    await expect(tray(page).getByRole("listitem")).toHaveCount(3);
    await expect(home(page).getByText("These changes aren’t in your saved browser copy.")).toBeVisible();
    const savedTab=await context.newPage();
    await savedTab.goto("/");
    await expect(tray(savedTab).locator("li b")).toHaveText([first.name,second.name]);
    await savedTab.close();
    await page.reload();
    const entries=tray(page).locator("li b");
    await expect(entries).toHaveText([first.name,second.name,unsaved.name]);
    await button(page,"Remove "+unsaved.name).click();
    await button(page,"Remove "+first.name).click();
    await expect(entries).toHaveText([second.name]);
    await page.reload();
    await expect(entries).toHaveText([second.name]);
    await expect(home(page).getByText("CSV detected",{exact:true})).toBeVisible();
    await home(page).getByRole("group",{name:"Tools for "+second.name})
      .getByRole("button",{name:"Open in Workbench",exact:true}).click();
    await expect(page).toHaveURL(/\/workbench/);
    await expect(page.getByRole("heading",{name:second.name,exact:true})).toBeVisible();
    await expect(page.getByRole("button",{name:"Trim spaces",exact:true})).toBeVisible();

    await page.goto("/");
    await expect(entries).toHaveText([second.name]);
    await button(page,"Clear tray").click();
    await expect(tray(page)).toHaveCount(0);
    await page.reload();
    await expect(button(page,"Choose files")).toBeEnabled();
    await expect(tray(page)).toHaveCount(0);
  });

  test("a picked mobile PNG and its preview stay through reload without saving a browser copy",async({page,context})=>{
    await page.setViewportSize({width:390,height:844});
    await page.goto("/");
    const name="camera-refresh.png";
    const png=await page.evaluate(()=>{
      const canvas=document.createElement("canvas");
      canvas.width=4;canvas.height=4;
      const pixels=canvas.getContext("2d")!;
      pixels.fillStyle="#754bfb";pixels.fillRect(0,0,4,4);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await expect(button(page,"Choose files")).toBeEnabled();
    await home(page).locator('input[type="file"]').setInputFiles({name,mimeType:"image/png",buffer:Buffer.from(png,"base64")});
    const preview=home(page).getByTestId("tray-file-preview").locator("img");
    await expect(tray(page).locator("li b")).toHaveText([name]);
    await expect(preview).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(/\/$/);
    await expect(tray(page).locator("li b")).toHaveText([name]);
    await expect(preview).toBeVisible();

    const fresh=await context.newPage();
    await fresh.goto("/");
    await expect(button(fresh,"Choose files")).toBeEnabled();
    await expect(tray(fresh)).toHaveCount(0);
    await fresh.close();

    await button(page,"Remove "+name).click();
    await expect(tray(page)).toHaveCount(0);
    await page.reload();
    await expect(button(page,"Choose files")).toBeEnabled();
    await expect(tray(page)).toHaveCount(0);
  });

  test("Home stays usable if the recovery database never answers",async({page})=>{
    await page.addInitScript(()=>{
      const open=indexedDB.open.bind(indexedDB);
      Object.defineProperty(indexedDB,"open",{value:(name:string,version?:number)=>{
        if(name==="noxtez-home-tray-draft")return {};
        return open(name,version);
      }});
    });
    await page.goto("/");
    await put(page,[first]);
    await expect(tray(page).locator("li b")).toHaveText([first.name]);
  });

  test("a delayed browser copy reopens an untouched tray but cannot replace a newer pick",async({page,context})=>{
    await page.goto("/");
    await put(page,[first]);
    await button(page,"Save tray in this browser").click();
    await expect(button(page,"Forget saved tray")).toBeEnabled();

    for(const pick of [false,true]){
      const reopen=await context.newPage();
      await reopen.addInitScript(()=>{
        const original=indexedDB.open.bind(indexedDB);
        let held=false;
        Object.defineProperty(indexedDB,"open",{value:(name:string,version?:number)=>{
          if(name!=="noxtez-home-tray-draft"||held)return original(name,version);
          held=true;
          let request:IDBOpenDBRequest;
          const proxy={
            get result(){return request.result;},
            get error(){return request.error;},
            onsuccess:null as IDBOpenDBRequest["onsuccess"],
            onerror:null as IDBOpenDBRequest["onerror"],
          };
          window.addEventListener("test:release-home-draft",()=>{
            request=original(name,version);
            request.onsuccess=event=>{
              proxy.onsuccess?.call(request,event);
              // Access created its transaction before this sentinel transaction.
              const marker=request.result.transaction("tray","readonly");
              marker.objectStore("tray").get("saved");
              marker.oncomplete=()=>{document.documentElement.dataset.homeDraftRead="done";};
            };
            request.onerror=event=>proxy.onerror?.call(request,event);
          },{once:true});
          return proxy;
        }});
      });
      await reopen.goto("/");
      await expect(button(reopen,"Choose files")).toBeEnabled();
      await expect(tray(reopen)).toHaveCount(0);
      if(pick){
        await put(reopen,[second]);
        await expect(tray(reopen).locator("li b")).toHaveText([second.name]);
      }
      await reopen.evaluate(()=>window.dispatchEvent(new Event("test:release-home-draft")));
      await expect(reopen.locator("html")).toHaveAttribute("data-home-draft-read","done");
      await expect(tray(reopen).locator("li b")).toHaveText([pick?second.name:first.name]);
      await reopen.close();
    }
  });

  test("forget removes the saved browser tray without changing open files; Settings also clears it",async({page,context})=>{
    await page.goto("/");
    await put(page,[first]);
    await button(page,"Save tray in this browser").click();
    await expect(button(page,"Forget saved tray")).toBeEnabled();
    const reopen=await context.newPage();
    await reopen.goto("/");
    await expect(tray(reopen).locator("li b")).toHaveText([first.name]);
    await button(reopen,"Forget saved tray").click();
    await expect(tray(reopen).locator("li b")).toHaveText([first.name]);
    await expect(button(reopen,"Save tray in this browser")).toBeEnabled();
    await reopen.reload();
    await expect(button(reopen,"Choose files")).toBeEnabled();
    await expect(tray(reopen)).toHaveCount(0);
    await put(reopen,[second]);
    await button(reopen,"Save tray in this browser").click();
    await expect(button(reopen,"Forget saved tray")).toBeEnabled();
    await reopen.goto("/settings");
    await reopen.getByRole("button",{name:"Clear local data",exact:true}).click();
    await reopen.getByRole("button",{name:"Confirm clear",exact:true}).click();
    await expect(reopen.getByRole("button",{name:"Clear local data",exact:true})).toBeVisible();
    await reopen.goto("/");
    await expect(button(reopen,"Choose files")).toBeEnabled();
    await expect(tray(reopen)).toHaveCount(0);
    await reopen.close();
  });
});
