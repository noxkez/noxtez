import assert from "node:assert/strict";
import test from "node:test";
import { buyMeACoffeeWidgetUrl, configuredBuyMeACoffeeUrl } from "../src/lib/support-link";

test("only the verified owner page gets an official widget; explicit disable remains available", () => {
  const defaultPage = configuredBuyMeACoffeeUrl();
  assert.equal(defaultPage,"https://buymeacoffee.com/noxkez");
  const frame = new URL(buyMeACoffeeWidgetUrl(defaultPage)!);
  assert.equal(frame.origin,"https://buymeacoffee.com");
  assert.equal(frame.pathname,"/widget/page/noxkez");
  assert.equal(frame.searchParams.get("description"),"Support me on Buy me a coffee!");
  assert.equal(frame.searchParams.get("color"),"#BD5FFF");
  assert.equal(configuredBuyMeACoffeeUrl(""),undefined);
  assert.equal(configuredBuyMeACoffeeUrl("https://example.test/noxkez"),undefined);
  assert.equal(configuredBuyMeACoffeeUrl("https://buymeacoffee.com/not-noxkez"),"https://buymeacoffee.com/not-noxkez");
  assert.equal(buyMeACoffeeWidgetUrl("https://buymeacoffee.com/not-noxkez"),undefined);
});
