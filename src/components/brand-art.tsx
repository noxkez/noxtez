// Decorative artwork only: callers supply the accessible name or visible label.
export function NoxtezArtwork() {
  return <><span className="noxtez-brand-mark" aria-hidden="true"/><span className="noxtez-brand-wordmark" aria-hidden="true"/></>;
}

export function CoffeeLogo() {
  return <img className="coffee-brand-logo" src="/buy-me-a-coffee.svg" width={17} height={24} alt=""/>;
}
