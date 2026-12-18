import {strict as assert} from "node:assert";
import {test} from "node:test";
import {categories,navigationCategories,orderToolsForNavigation} from "../src/lib/catalog";

test("public category order pins business, developer and PDF without changing the base registry",()=>{
  const pinned=["business","developer","pdf"];
  assert.deepEqual(navigationCategories.map(category=>category.id),[...pinned,...categories.map(category=>category.id).filter(id=>!pinned.includes(id))]);
  assert.equal(new Set(navigationCategories.map(category=>category.id)).size,categories.length);
  for(const category of navigationCategories)assert.ok(categories.includes(category));
  assert.equal(categories[0].id,"pdf");
});

test("unfiltered catalog groups business, developer and PDF without sorting tools inside each category",()=>{
  const original=[{category:"pdf",id:"p"},{category:"developer",id:"d2"},{category:"business",id:"b2"},{category:"data",id:"x"},{category:"developer",id:"d1"},{category:"business",id:"b1"}] as const;
  assert.deepEqual(orderToolsForNavigation(original).map(tool=>tool.id),["b2","b1","d2","d1","p","x"]);
  assert.equal(original[0].id,"p");
});