export const brand = process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Noxtez";
export const siteUrl = new URL(process.env.SITE_URL || "https://noxtez.com");
export const contactEmail = process.env.CONTACT_EMAIL?.trim() || "";

