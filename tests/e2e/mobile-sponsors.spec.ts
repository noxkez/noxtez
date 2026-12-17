import {expect,test} from "@playwright/test";

test("phone stacks ads while wide homepage keeps tools left and two sponsor columns right",async({page})=>{
  for(const width of [390,1440]){
    const phone=width===390;
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-large",/^[01]$/);
    const drop=page.locator(".launchpad");
    await expect(drop.getByRole("heading",{level:1})).toBeVisible();
    await expect(drop.getByRole("button",{name:"Choose files",exact:true})).toBeVisible();
    for(const name of ["Quick actions","Browse by category","Workflows and community"]){
      const section=page.getByRole("region",{name});
      if(phone)await expect(section).toBeHidden(); else await expect(section).toBeVisible();
    }
    const homepage=page.locator(".tool-home-stage");
    if(phone) await expect(homepage.locator(".tool-home-secondary")).toBeHidden();
    const board=page.getByRole("complementary",{name:"Sponsored placements"});
    await expect(board).toBeVisible();
    const dropBox=(await drop.boundingBox())!;
    const boardBox=(await board.boundingBox())!;
    if(phone)expect(boardBox.y).toBeGreaterThanOrEqual(dropBox.y+dropBox.height);
    else{
      expect(boardBox.x).toBeGreaterThanOrEqual(dropBox.x+dropBox.width);
      expect(Math.abs(boardBox.y-dropBox.y)).toBeLessThan(1);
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
    expect(layout.columns).toBe(phone?1:2);
    for(const [i,card] of layout.cards.entries()){
      expect(card.bottom-card.top).toBeGreaterThanOrEqual(68);
      if(phone){
        expect(Math.abs(card.left)).toBeLessThan(1);
        expect(Math.abs(card.width-layout.width)).toBeLessThan(1);
        if(i)expect(card.top).toBeGreaterThanOrEqual(layout.cards[i-1].bottom);
      }else{
        expect(card.width).toBeLessThan(layout.width/2);
        if(i%2===1){
          expect(card.left).toBeGreaterThan(layout.cards[i-1].left);
          expect(Math.abs(card.top-layout.cards[i-1].top)).toBeLessThan(1);
        }
      }
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});
