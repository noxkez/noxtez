# Architecture

Noxtez uses Next.js App Router with TypeScript, React, Tailwind, Lucide icons, local variable fonts and CSS design tokens. The public shell serves tool metadata and loads the full Tez panel only when opened.

The registry supplies routes, navigation, search, discovery and verified guidance. CPU-intensive tool inputs and results stay in a dedicated Web Worker. The worker loads processing engines on demand and is terminated when cancelled or timed out. Cross-tool file staging holds references in memory until the destination tool claims them. Browser storage holds preferences and tool IDs.

The server owns sessions, community writes, owner operations and sponsor metrics. PostgreSQL provides constraints and transactions. Public-room updates use Server-Sent Events and a room version counter. History uses a database key cursor. PGlite runs the same schema for local development and integration tests.

Tez catalog mode uses local registry metadata and keyword matching. Configured general AI requests stream via a server-only adapter. The model has no tools or privileged operations. A PostgreSQL counter reserves a daily inference request before each provider call. Aggregate usage and cost estimates use metrics returned by the provider.

## Dashboard and editors

The animated folder uses CSS perspective with separate interactive document, photo and color tiles. A pause button and reduced-motion support are available. The sponsor grid reserves a featured placement and numbered standard positions. Active booking writes serialize on the home capacity setting. Anonymous requests do not reserve inventory.

The 50 visual editors are loaded by family when opened. They use browser canvas, the Web Audio API, PDF.js, pdf-lib, jsPDF and fflate. Files stay client-side. The optional recent file database uses IndexedDB. Saving a copy requires separate consent and applies to future files. Tool usage counts stay in local storage and are used for personal rankings.

## Archived homepage artwork

[The toolbox illustration](public/toolbox.webp) was generated with the built-in image generator and optimized as WebP. The original prompt follows.

> Use case: stylized-concept. A high-end CGI product illustration for a digital tools homepage. Wide landscape 3:2 artwork, no typography. A single open, bright, rich cobalt-blue glossy 3D hard shell toolbox with rounded edges, practical small silver clasp and handle on a fluffy bank of white clouds, floating in a crisp pale blue morning sky. The complete toolbox is compact in frame and positioned slightly right of center, fully visible with generous sky around. A few expressive, beautifully rendered tools peek out at different angles: a 3D polished silver adjustable wrench, a colorful yellow measuring ruler and a white rounded photo tile with a miniature green mountain valley and orange sun, a white page with a folded corner. A couple of little glossy gold four-point sparkles hovering in space on both sides. Clean art-directed, tactile, sunlit materials, soft shadows, playful volumetric details, punchy cobalt, butter yellow, white, lush airy clouds along the bottom, pale sky right to the top edge. Sophisticated friendly desktop icon design, premium 3D render. Keep the sky empty at far left. No text, no writing, no numbers, no interface, no borders, no labels, no logo, no wallpaper pattern, no dark colors in the background.
