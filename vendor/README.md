# Bundled libraries

Only the parts this site uses, bundled with esbuild so the page doesn't depend on a CDN.

| File | From | Licence |
|---|---|---|
| `three.js` | three 0.188.0 | MIT, © 2010-2026 Three.js Authors |
| `motion.js` | motion 15.0.3 (Framer's animation library) | MIT, © Motion |

To rebuild one, export the names listed at the end of the file from its package and run
`npx esbuild entry.js --bundle --format=esm --minify --target=es2022 --legal-comments=eof --outfile=vendor/<file>`.
