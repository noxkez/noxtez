import {writeFileSync} from "node:fs";
import {categories,tools,toolPath} from "../src/lib/catalog";
const lines=["# Noxtez tool inventory","","This file lists each registered tool once. The public directory filters entries using the owner's tool and category settings. Run `pnpm exec tsx scripts/inventory.ts` to regenerate this inventory.","","| Category | Tools |","| --- | ---: |"];
for(const c of categories)lines.push("| "+c.name+" | "+tools.filter(t=>t.category===c.id).length+" |");
lines.push("| **Total** | **"+tools.length+"** |");
for(const c of categories){
  lines.push("","## "+c.name,"","| Tool | Route |","| --- | --- |");
  for(const t of tools.filter(t=>t.category===c.id).sort((a,b)=>a.title.localeCompare(b.title,"en"))){
    lines.push("| "+t.title.replaceAll("|","\\|")+" | `"+toolPath(t.id)+"` |");
  }
}
writeFileSync("TOOL_INVENTORY.md",lines.join("\n")+"\n");
console.log(lines.slice(0,6+categories.length).join("\n"));
