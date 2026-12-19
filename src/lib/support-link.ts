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
