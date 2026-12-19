const ownerCoffeePage = "https://buymeacoffee.com/noxkez";

export function buyMeACoffeeUrl(value?: string): string | undefined {
  // An operator must verify ownership before setting a link; absent or invalid configuration stays off.
  const match = value?.trim().match(/^https:\/\/(?:www\.)?buymeacoffee\.com\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,63})\/?$/);
  if (!match) return;
  return "https://buymeacoffee.com/" + match[1];
}

export function configuredBuyMeACoffeeUrl(value?: string): string | undefined {
  return value === undefined ? ownerCoffeePage : buyMeACoffeeUrl(value);
}

export function buyMeACoffeeWidgetUrl(value?: string): string | undefined {
  const page = buyMeACoffeeUrl(value);
  if (page !== ownerCoffeePage) return;
  // Use the official checkout frame opened by the provider's launcher,
  // without letting the launcher run against the Noxtez origin.
  const target = new URL("https://buymeacoffee.com/widget/page/" + page.split("/").at(-1));
  target.searchParams.set("description","Support me on Buy me a coffee!");
  target.searchParams.set("color","#BD5FFF");
  return target.href;
}
