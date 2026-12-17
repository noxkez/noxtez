# Tool registry

Definitions in **src/lib/catalog.ts** describe input and output formats, permissions, processing environment, file limits, SEO, instructions, test status, and related utilities. The application derives its public catalog from implemented registry entries and owner enablement rules. Owner controls may disable tools or categories and feature catalog tools on the homepage.

Add a utility by registering a stable route ID, implementing its engine, then covering its primary operation and relevant input boundaries with tests. Browser-dependent operations need an end-to-end fixture. Update tool copy to describe actual behavior and limits. A flexible catalog entry belongs on the roadmap until its engine and tests exist.

Workflow and utility execution share the same engines. The initial CSV workflow runs deduplication followed by JSON conversion; staged files and intermediate data stay inside the browser.


## Catalog inspection

The [complete inventory](TOOL_INVENTORY.md) groups individual tool routes by category. Run **pnpm exec tsx scripts/inventory.ts** when the registry changes. The site counts enabled entries dynamically. A route represents a separate operation or barcode standard. Converters group all supported unit pairs for a single measurement.

Fields, sample data and identifiers live in **src/lib/directory**. The operation runner only selects functions from the compiled registry. Specialized libraries load in a worker on demand. Some spreadsheet descriptions come from Formula.js. Its [license](public/formulajs-LICENSE.txt) accompanies the app.

Interactive editors use **src/lib/directory/studio.ts** and **src/components/studio**. Their visual controls and file outputs are covered by Playwright. Project settings, sponsor controls, personal rankings and the community do not count as utilities.
