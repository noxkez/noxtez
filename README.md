# Noxtez

A Next.js and TypeScript workspace with [1,020 registered tools](TOOL_INVENTORY.md) in 17 categories, public community rooms, sponsor placements, an owner dashboard, and Tez tool guidance.

## Run locally

Use Node.js 22.18 or newer and pnpm 11.

1. Run **pnpm install --frozen-lockfile**.
2. For a new checkout, copy **.env.example** to **.env.local**. Its defaults configure a persistent local PostgreSQL database through PGlite.
3. Run **pnpm dev** and open [http://127.0.0.1:3000](http://127.0.0.1:3000). For the local PGlite preview you can also use localhost on the same port. Hosted sites require an exact **SITE_URL**.

Public tools and Tez catalog guidance also work with the database disabled. The community uses public rooms and browser-bound guest sessions. The owner URL is **/owner** once the database and both owner credentials are configured. General AI uses a separately configured provider.

## Everyday workflows

- Use the homepage to paste an image, text, JSON or a HEX value, or select multiple files. A shortcut opens the appropriate tool with the input already loaded.
- Use the tabs under Quick actions to switch between photos, design, documents, personal utilities, work, games, life, media and code.
- In **/settings** choose white, jet black, or the device theme. Filenames and saved copies are independent local opt-ins. Reopening a file requires a saved copy. The top-right profile manages your separate community identity.
- In **/owner**, open Sponsors to choose the homepage capacity, schedule campaigns or prepare a booking from an inquiry.

## Owner access

See [Owner setup](OWNER_AUTH.md) for configuring your single pre-created Supabase Auth user, enrolling your authenticator, and signing into **/owner**. Email/password and a verified six-digit code are required.

## New workflows

See the [browser-local workflow tools](WORKFLOWS.md) for sales analysis, invoice OCR, follow-up queues, regional language tools, career and recall practice, AI log analysis and clips.

Open **/workflows/csv** from the Data & Spreadsheets category to find local CSV pivot/unpivot, schema validation, reconciliation, splitting, header-aligned append, and delimiter conversion. Split and append support up to 4 MB per file; append supports up to 12 files and 8 MB total. Reconciliation supports up to five exact key-column pairs and optional decimal amount comparisons, with right-minus-left deltas and source record numbers. Amounts use plain decimals with up to 24 digits before the decimal point and 12 after, without currency symbols or grouping separators.

See the [item-by-item checklist](REQUESTED_TOOLS.md) for requests 959–1007 and the ten additional developer tools. The unified PDF Editor keeps a working copy while you switch editing tools. Each edit changes that copy, with up to eight levels of undo subject to a memory limit. Download to keep the result.

The build, development and test commands stage PDFium, the OCR worker, the English language data and library licenses from installed packages into **public/engines**. Use **node scripts/local-assets.mjs** before calling Next.js or the test runner directly in a fresh checkout. Serve **public/engines** at the same origin.

## Verification

- **pnpm typecheck** checks TypeScript and routes.
- **pnpm test** runs processing and PostgreSQL integration tests.
- **pnpm test:e2e** runs browser workflows and responsive checks.
- **pnpm build** builds the production application.

See [release status](RELEASE_STATUS.md), [deployment](DEPLOYMENT.md), [security](SECURITY.md), and [roadmap](ROADMAP.md).

