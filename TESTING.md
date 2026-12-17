# Testing

- **pnpm typecheck** runs Next.js route generation and the strict TypeScript checker.
- **pnpm test** covers the processing engines, data validation, Tez recommendations and provider adapter, PostgreSQL RLS, hashed credentials, TOTP replay, rate limiting, moderation, and sponsor accounting.
- **pnpm test:e2e** runs on Edge by default on Windows. On Linux install Chromium with **pnpm exec playwright install chromium**. The suite starts its own isolated in-memory PostgreSQL database. Set **E2E_PRODUCTION=1** after a successful build to exercise the production server.
- The browser suite uses real input fixtures and downloads. It checks the workspace at widths of 320, 375, 390, 768, 1024, 1440, and 1920 pixels.
- The provider transport fixture tests chunked streaming, failure, and cancellation. Live model verification requires operator-provided credentials and an allowed model.

Use **node scripts/local-assets.mjs** before executing tests directly on a fresh checkout. The **pnpm test** command stages these assets automatically.

Record execution results and live-service gaps in [release status](RELEASE_STATUS.md).


The directory suite checks title lookups and route constraints for 1,000 tools. It runs 781 operation examples, tests each measurement unit in both directions, compares 50 calculators with numerical fixtures, checks 30 text and data outputs, and reopens the output of four additional page operations. The existing fixtures cover the original 36 tools. The Edge worker test sends the 861 non-PDF examples through the compiled engine. Tests cover representative examples and selected negative cases. They do not independently establish the accuracy of every formula for all inputs or verify barcode readability on physical scanners.

With the full catalog enabled on port 3000, run **node scripts/check-local-routes.mjs** to compare the local sitemap and inventory, fetch each tool workspace, and check the owner sign-in form. The script only reads localhost.

The additional studio suite in **tests/e2e/studio.spec.ts** exercises visual editors and actual downloads. The video fixture wraps a canvas-generated VP8 keyframe in WebM so the check is independent of headless display refresh. The photo checks inspect PNG dimensions. PDF checks reopen the exported documents, read text, inspect page order and validate ZIP contents. The archive, audio and business workflows check the formats of real exports.

## Local preview checks

With the complete production preview running on 127.0.0.1 port 3000, run **pnpm exec tsx scripts/check-mobile.ts** to check initial layouts at 320 pixels for the interactive tools and the settings, recent and saved pages. Run **node scripts/capture-preview.mjs** to regenerate the desktop, mobile and color-picker images in **preview/**. Both checks open clean browser contexts.

**tests/e2e/editing.spec.ts** checks the integrated editor, recognition and extraction from an image-only PDF, object edits, markup, link and outline updates, and every new code formatter. **tests/e2e/everyday.spec.ts** exercises the games, clocks, personal tools, loopback sign-in, themes, settings and unpaginated directory. **tests/requests.test.ts** verifies known unit conversions and origin rejection cases. **tests/pdf-text.test.ts** inspects the actual text objects after replacement and deletion.

With the preview on port 3000, **node scripts/check-upload.mjs** uses a synthetic WebP in a 375 px phone viewport and a 1366 px desktop viewport. It checks all 18 matching actions and icons, checks for clipping, opens Remove Image Metadata, verifies the editor starts near the top of the page and downloads the PNG.
