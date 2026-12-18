import test from "node:test";
import assert from "node:assert/strict";
import {buyMeACoffeeUrl} from "../src/lib/support-link";
import {languages,normalizedUiLanguage,uiMessages} from "../src/lib/ui-language";

test("support stays off until HTTPS Buy Me a Coffee creator URL is configured",()=>{
  for(const value of [undefined,"","http://buymeacoffee.com/creator","https://buymeacoffee.com.evil.test/creator","https://evil.test/buymeacoffee.com/creator","https://user@buymeacoffee.com/creator","https://buymeacoffee.com","https://buymeacoffee.com/creator/something","https://buymeacoffee.com/creator?other=1","https://buymeacoffee.com/creator#x","https://buymeacoffee.com/%2e%2e","https://buymeacoffee.com\\evil.test/creator"]){
    assert.equal(buyMeACoffeeUrl(value),undefined,value);
  }
  assert.equal(buyMeACoffeeUrl(" https://www.buymeacoffee.com/Example_1/ "),"https://buymeacoffee.com/Example_1");
});

test("interface language validates cookie values and supplies a full shell dictionary",()=>{
  for(const input of [undefined,"","HI","fr","__proto__","constructor","ar-EG",{}])assert.equal(normalizedUiLanguage(input),"en");
  const keys=Object.keys(uiMessages.en).sort();
  for(const lang of Object.keys(languages)){
    const normalized=normalizedUiLanguage(lang);
    assert.equal(normalized,lang);
    assert.deepEqual(Object.keys(uiMessages[normalized]).sort(),keys);
    assert.ok(uiMessages[normalized].search.includes("{count}"));
  }
});
