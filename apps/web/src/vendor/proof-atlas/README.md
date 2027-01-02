# Proof Atlas viewer

A built copy of the Proof Atlas viewer, version 0.1.0, by its authors in the Cairo VM Lean project.
Licensed under Apache-2.0; see [LICENSE](LICENSE). Nothing here is edited by hand: the site changes
how it looks from outside, in `features/proofs/skin.ts`.

To rebuild it, run this in `tools/proof-atlas` of a Cairo VM Lean checkout, with `SITE` set to this
repository:

```sh
npm ci && npm run build
OUT=$SITE/apps/web/src/vendor/proof-atlas
npx esbuild src/view.ts --bundle --format=esm --charset=utf8 --outfile=$OUT/view.js
cp dist/{view,index,theme,poster,layout}.d.ts ../../LICENSE $OUT/
```
