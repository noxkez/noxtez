import assert from "node:assert/strict";
import test from "node:test";
import { configuredBuyMeACoffeeUrl } from "../src/lib/support-link";

test("the support link defaults to the verified owner and can be explicitly disabled", () => {
  const defaultPage = configuredBuyMeACoffeeUrl();
  assert.equal(defaultPage,"https://buymeacoffee.com/noxkez");
  assert.equal(configuredBuyMeACoffeeUrl(""),undefined);
  assert.equal(configuredBuyMeACoffeeUrl("https://example.test/noxkez"),undefined);
  assert.equal(configuredBuyMeACoffeeUrl("https://buymeacoffee.com/not-noxkez"),"https://buymeacoffee.com/not-noxkez");
});
