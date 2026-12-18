import assert from "node:assert/strict";
import {test} from "node:test";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {SponsorBoardView} from "../src/components/sponsor";
import type {Sponsor} from "../src/server/sponsors";

test("a sponsor data outage keeps general sponsorship reachable without offering unverified slots",()=>{
  const html=renderToStaticMarkup(createElement(SponsorBoardView,{capacity:null,ads:[]}));
  assert.match(html,/aria-label="Sponsored placements"/);
  assert.match(html,/couldn’t check placement availability/);
  assert.match(html,/href="\/contact#sponsorship"/);
  assert.doesNotMatch(html,/class="ad-tile|\/contact\?slot=|\/api\/sponsors\//);
});

test("intentional capacity zero still removes the sponsor board",()=>{
  assert.equal(renderToStaticMarkup(createElement(SponsorBoardView,{capacity:0,ads:[]})),"");
});

test("configured empty and booked slots retain their respective destinations",()=>{
  const ad:Sponsor={slot:2,id:"example-id",name:"Example",description:"",logo:"",destination:"https://example.com",placement:"home",starts_at:"",ends_at:"",active:true};
  const html=renderToStaticMarkup(createElement(SponsorBoardView,{capacity:2,ads:[ad]}));
  assert.match(html,/1 open/);
  assert.match(html,/href="\/contact\?slot=1#sponsorship"/);
  assert.match(html,/href="\/api\/sponsors\/example-id"/);
  assert.doesNotMatch(html,/href="\/contact\?slot=2/);
});
