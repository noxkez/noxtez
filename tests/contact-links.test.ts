import test from "node:test";
import assert from "node:assert/strict";
import {createPublicContactLinks,sponsorshipSlot} from "../src/lib/contact-links";

test("public contact cards require explicit valid destinations and keep slot context in the subject",()=>{
 const links=createPublicContactLinks({
   email:"ads+partners@example.com",github:"https://github.com/example",
   linkedin:"https://www.linkedin.com/company/example/",instagram:"javascript:alert(1)",
   facebook:"https://facebook.com.example.org/page",youtube:"https://someone@www.youtube.com/channel/example",
   x:"https://x.com/"
 },2);
 assert.deepEqual(links.map(x=>x.id),["email","github","linkedin"]);
 assert.match(links[0].href,/^mailto:ads%2Bpartners@example\.com\?subject=/);
 assert.match(decodeURIComponent(links[0].href),/slot 02/);
 assert.deepEqual(createPublicContactLinks({email:"owner@example.com?bcc=example@example.net"},null),[]);
 assert.deepEqual(createPublicContactLinks({},null),[]);
});

test("malformed, repeated and out-of-range sponsor slot queries are not trusted",()=>{
 assert.equal(sponsorshipSlot("1",5),1);
 assert.equal(sponsorshipSlot("24"),24);
 for(const input of ["0","25","01","1.2","1e1",["1","2"],undefined,"4"])assert.equal(sponsorshipSlot(input,3),null);
});
