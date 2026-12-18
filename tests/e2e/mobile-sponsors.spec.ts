import {expect,test} from "@playwright/test";

test("sponsors follow the file drop on phones and tablets and sit to the right on laptops and desktops",async({page})=>{
  for(const width of [390,768,1024,1280,1440]){
    const phone=width===390;
    const stacked=width<1050;
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const drop=page.locator(".launchpad");
    await expect(drop.getByRole("heading",{level:1})).toBeVisible();
    await expect(drop.getByRole("button",{name:"Choose files",exact:true})).toBeVisible();
    for(const name of ["Quick actions","Workflows and community"]){
      const section=page.getByRole("region",{name});
      if(phone)await expect(section).toBeHidden(); else await expect(section).toBeVisible();
    }
    const homepage=page.locator(".tool-home-stage");
    if(phone) await expect(homepage.locator(".tool-home-secondary")).toBeHidden();
    const board=page.getByRole("complementary",{name:"Sponsored placements"});
    await expect(board).toBeVisible();
    const banner=page.locator(".home-drop-support");
    await expect(banner.getByRole("link",{name:"Connect",exact:true})).toHaveAttribute("href","/contact");
    const bannerBox=(await banner.boundingBox())!;
    const fileRegionBox=(await page.locator(".home-file-region").boundingBox())!;
    const dropBox=(await drop.boundingBox())!;
    expect(dropBox.y).toBeGreaterThanOrEqual(bannerBox.y+bannerBox.height);
    const boardBox=(await board.boundingBox())!;
    const categories=page.getByRole("region",{name:"Browse by category",exact:true});
    await expect(categories).toBeVisible();
    const catalogBox=(await categories.boundingBox())!;
    if(stacked){
      expect(boardBox.y).toBeGreaterThanOrEqual(dropBox.y+dropBox.height);
      expect(catalogBox.y).toBeGreaterThanOrEqual(boardBox.y+boardBox.height);
      if(phone){
        await expect(categories.getByRole("link",{name:"Browse all tools",exact:true})).toHaveAttribute("href","/tools");
        const grid=categories.locator(".category-grid");
        expect(await grid.evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(" ").length)).toBe(2);
        const card=grid.locator('a[href="/categories/pdf"]');
        await expect(card.locator("svg")).toBeVisible();
        const cards=await grid.locator("a.category-card").evaluateAll(links=>links.map(link=>({
          href:link.getAttribute("href"), count:Number(link.querySelector("small")?.textContent?.match(/^\d+/)?.[0]??0),
      })));
      expect(cards.length).toBeGreaterThan(1);
      const count=cards.reduce((total,card)=>total+card.count,0);
      await expect(page.getByRole("button",{name:"Search "+count+" tools by name or task"})).toBeVisible();
      await page.getByRole("button",{name:"Open navigation"}).click();
      const nav=page.getByRole("navigation",{name:"Mobile navigation"});
      await expect(nav.getByRole("link",{name:"Home",exact:true})).toHaveAttribute("href","/");
      await expect(nav.getByRole("link",{name:"Discover",exact:true})).toHaveCount(0);
      const enabled=await nav.locator(".nav-categories a").evaluateAll(links=>links.map(link=>({
        href:link.getAttribute("href"), count:Number(link.querySelector(".nav-count")?.textContent??0),
      })));
      expect(cards).toEqual(enabled);
      await page.getByRole("button",{name:"Close navigation"}).click();
      }
    }
    else{
      expect(boardBox.x).toBeGreaterThanOrEqual(dropBox.x+dropBox.width);
      expect(Math.abs(catalogBox.x-dropBox.x)).toBeLessThan(1);
      const nav=page.getByRole("navigation",{name:"Primary navigation"});
      await expect(nav.getByRole("link",{name:"Home",exact:true})).toHaveAttribute("href","/");
      await expect(nav.getByRole("link",{name:"Discover",exact:true})).toHaveCount(0);
      expect(Math.abs(boardBox.y-fileRegionBox.y)).toBeLessThan(1);
      expect(Math.abs((await page.getByRole("region",{name:"Quick actions"}).boundingBox())!.x-dropBox.x)).toBeLessThan(1);
    }
    const layout=await board.locator(".board-grid").evaluate(node=>{
      const parent=node.getBoundingClientRect();
      return {width:parent.width, columns:getComputedStyle(node).gridTemplateColumns.split(" ").length,
        cards:Array.from(node.querySelectorAll(".ad-tile"), card=>{
          const rect=card.getBoundingClientRect();
          return {left:rect.left-parent.left,width:rect.width,top:rect.top,bottom:rect.bottom};
        })};
    });
    expect(layout.cards.length).toBe(5);
    expect(layout.columns).toBe(stacked?1:2);
    for(const [i,card] of layout.cards.entries()){
      expect(card.bottom-card.top).toBeGreaterThanOrEqual(68);
      if(stacked){
        expect(Math.abs(card.left)).toBeLessThan(1);
        expect(Math.abs(card.width-layout.width)).toBeLessThan(1);
        if(i)expect(card.top).toBeGreaterThanOrEqual(layout.cards[i-1].bottom);
      }else{
        expect(card.width).toBeLessThan(layout.width/2);
        expect(card.width).toBeGreaterThanOrEqual(width>=1440?200:160);
        expect(card.bottom-card.top).toBeGreaterThanOrEqual(120);
        if(i%2===1){
          expect(card.left).toBeGreaterThan(layout.cards[i-1].left);
          expect(Math.abs(card.top-layout.cards[i-1].top)).toBeLessThan(1);
        }
      }
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});
