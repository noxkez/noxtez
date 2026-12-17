# Noxtez

A Next.js and TypeScript workspace with [registered tools](TOOL_INVENTORY.md) in 17 categories, public community rooms, sponsor placements, an owner dashboard, and Tez tool guidance.

## Run locally

Use Node.js 22.18 or newer and pnpm 11.

1. Run **pnpm install --frozen-lockfile**.
2. For a new checkout, copy **.env.example** to **.env.local**. Its defaults configure a persistent local PostgreSQL database through PGlite.
3. Run **pnpm dev** and open [http://127.0.0.1:3000](http://127.0.0.1:3000). For the local PGlite preview you can also use localhost on the same port. Hosted sites require an exact **SITE_URL**.

Public tools and Tez catalog guidance also work with the database disabled. The community uses public rooms and browser-bound guest sessions. The owner URL is **/owner** once the database and both owner credentials are configured. General AI uses a separately configured provider.

### Open a private preview on Android over Wi-Fi

Use a fresh local checkout on your Windows computer with your phone on the **same trusted Wi-Fi**. In PowerShell, run `ipconfig` and find the Wi-Fi adapter's IPv4 address. Use that address in place of `192.168.1.23` below.

1. Follow the local install steps above. In the preview checkout's `.env.local`, set `SITE_URL=http://192.168.1.23:3000` and keep `NOXTEZ_LOCAL_DB=1`. Leave production database credentials, owner credentials and AI keys blank.
2. Run `pnpm dev --hostname 0.0.0.0` in the checkout. If Windows Firewall asks, allow Node.js only on private networks. Leave the terminal and computer running.
3. On Android, open `http://192.168.1.23:3000` in Chrome. Use the same IP and port as `SITE_URL`. In this HTTP preview, file selection and manual paste work without secure-context permissions; clipboard buttons and other HTTPS-only features may not.

Do not use guest or public Wi-Fi or forward the port on your router. If Android cannot connect, check the Wi-Fi address, firewall and whether the router isolates devices. Stop the server with Ctrl+C when done.

## Everyday workflows

- Open **CSV tools by task** from **Data & Spreadsheets** to find the right browser-only tool for editing, validating, reshaping, splitting, combining, or converting CSV files.

- Use the homepage to paste an image, text, JSON or a HEX value, or select multiple files. A shortcut opens the appropriate tool with the input already loaded.
- Use the tabs under Quick actions to switch between photos, design, documents, personal utilities, work, games, life, media and code.
- In **/settings** choose white, jet black, or the device theme. Filenames and saved copies are independent local opt-ins. Reopening a file requires a saved copy. The top-right profile manages your separate community identity.
- In **/owner**, open Sponsors to choose the homepage capacity, schedule campaigns or prepare a booking from an inquiry.

## Owner access

Use **/owner**. For the local preview, run **pnpm owner:pair** in a private interactive terminal in the project folder. Scan the QR code with your authenticator, close the terminal, and enter the **OWNER_ACCESS_KEY** from your private **.env.local** along with the current six-digit code. Keep the QR and both configuration values private. Allow automatic time synchronization. A code expires every 30 seconds and each accepted code can be used once.

## New workflows

See the [item-by-item checklist](REQUESTED_TOOLS.md) for requests 959–1007 and the ten additional developer tools. The unified PDF Editor keeps a working copy while you switch editing tools. Each edit changes that copy, with up to eight levels of undo subject to a memory limit. Download to keep the result.

The build, development and test commands stage PDFium, the OCR worker, the English language data and library licenses from installed packages into **public/engines**. Use **node scripts/local-assets.mjs** before calling Next.js or the test runner directly in a fresh checkout. Serve **public/engines** at the same origin.

## Verification

- **pnpm typecheck** checks TypeScript and routes.
- **pnpm test** runs processing and PostgreSQL integration tests.
- **pnpm test:e2e** runs browser workflows and responsive checks.
- **pnpm build** builds the production application.

See [release status](RELEASE_STATUS.md), [deployment](DEPLOYMENT.md), [security](SECURITY.md), and [roadmap](ROADMAP.md).

