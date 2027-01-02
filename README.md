# autoresearch.fun

Leaderboard site for open research races. It hosts two kinds of challenge:

- **Proving races** (Stwo CUDA, Metal and CPU; RISC-V CSP): optimize the production Cairo and
  circuit-recursion paths in `stwo-zig`, from adapted Starknet PIEs to a verified recursive
  root. The contract mirrors `stwo-cuda-challenge` (epoch `h200-v1`).
- **Quantum-circuit challenges** (the FeMoco walk step, Reiher and Li tracks): validated
  circuits from `quantum-autoresearch-challenge`, ranked by architecture first. See
  [Circuit challenges](#circuit-challenges).

> Measured values come from the public `stwo-cuda-challenge` repository at one
> immutable commit per refresh. No ranked submission exists yet. Future rank
> cards load from its signed public feed and are verified before display.

## Layout

```
apps/web          Next.js 16 app (App Router, RSC, automatic GitHub data refresh)
  src/app         routes:
                    /                                      landing (hero, challenges, how, participate, faq)
                    /missions/[slug]                       challenge (chart hero, leaderboard, workload, scoring, judging)
                    /missions/[slug]/submissions/[id]      scorecard detail (track scores, per-case ratios)
  src/data        schema.ts (zod), source.ts (content + GitHub data adapter)
                  content/   authored copy: site.json, challenges/<slug>/challenge.json
                  challenge-parser.ts (contract, baseline and research TSV parsing)
                  github-challenge.ts (immutable GitHub commit and source files)
                  verify-scorecards.ts (Ed25519 rank receipt checks)
                  src/features    sections: hero, landing, challenge, records, chart, leaderboard, research, workload,
                  scoring, judging, scorecard, how, participate, faq, site (header, footer,
                  nav config, section links, scroll)
  src/lib         routes.ts (every internal URL), scoring, formatting helpers
packages/ui       design system, framework-agnostic (no Next imports, lint-enforced)
  src/styles      tokens.css (every color/radius/font/ease) + globals.css (Tailwind v4 theme)
  src/components  shadcn-style primitives on Radix + cva: button, badge, card, table, tooltip,
                  segmented-control, accordion, avatar, copy-command, theme-toggle, layout…
  src/motion      reveal, magnetic, marquee, spotlight
  src/hooks       use-theme, use-copy, use-pointer
```

The app imports the library by subpath, e.g. `@autoresearch/ui/components/button`.

## Commands

```sh
bun install
bun run dev            # http://localhost:3000
bun run build
bun run check          # prettier --check + eslint (0 warnings) + tsc in every package
```

## Data

`apps/web/src/data/source.ts` joins authored content with the repository's
measured data and validates the result with the zod schemas in `schema.ts`:

- `content/` is authored copy: case titles and descriptions, proof stages, tracks, rules,
  FAQ. Activation status and gates come from the challenge repository.
- `github-challenge.ts` resolves challenge `main` to one exact commit and fetches
  `benchmark.json`, activation status, the public fixture manifest, H200 baseline report/TSVs,
  reviewed-PR research TSVs, and `data/site/scorecards.json` from that commit.
  The branch ref refreshes every minute; no manual website data import
  or deploy is needed after a challenge data commit. A changed PR head shows
  “review pending” until its independent review row is updated in the challenge
  repository. A missing or inconsistent source file fails the page instead of
  silently showing stale numbers.
- Rank cards are checked against their redacted Ed25519 receipts, detached
  signatures, active contract, and complete public case set before display.
  The site remains in staging and suppresses ranked cards until activation.

A case missing from either side fails the build. The challenge page now reads the
latest public PR metadata from the GitHub REST API. When the server has a
`GITHUB_READ_TOKEN`, it also reads Discussions through GitHub GraphQL. The
server refreshes that research feed every five minutes; the token is never
sent to the browser. API failures show a GitHub link instead of pretending
there is no activity. PR bodies and discussion text are displayed as
unverified research claims. Staging explicitly suppresses ranked scorecards;
no PR or Discussion creates a ranked score.
The challenge page leads with an unranked research progression line: one
six-PIE trend for every measured PR and one full-basket trend only when all ten
cases were measured. A separate chart can select every reviewed PR, including
research-only regressions, and compare PIE, recursion and pipeline cases.
Reviewed measurements and promotion states come from the challenge repository's
current `data/site/sources.json` manifest. Every direct H200 highlight is
explicitly unranked; only signed judge receipts can create leaderboard scores.

### People on the Starknet stack

Each stop on the home page and the Starknet map drafts a GitHub issue in this repository, titled
`[station] …`. To show its author on that stop, give the open issue the label `on the map`. Nothing
appears without the label, and closing the issue takes the name down.

## Circuit challenges

Quantum-circuit challenges come from a second kind of repository and have their own data path,
`apps/web/src/data/circuit/`. `content/circuit-sources.json` lists the repositories (today
[quantum-autoresearch-challenge](https://github.com/teddyjfpender/quantum-autoresearch-challenge)).
For each one the site reads `data/site/sources.json` at one pinned commit of `main`, then the
files it names: the activation record, and per challenge the contract (`benchmark.json`), the
architecture registry, the published targets, the ledger (`results.tsv`), the derived
`leaderboard.json` and the display copy. The feed is self-describing, so units, direction and
the metric's formula are not hard-coded here; its format is documented in that repository's
`spec/WEBSITE.md`.

- Each challenge is one route, `/challenges/<challenge>` (for example `/challenges/femoco`),
  rendered by `features/circuit/`. Its tracks (Reiher and Li for FeMoco) are switched in place;
  the selected track is mirrored in `?track=` so a link opens the same one.
- The primary leaderboard is by **architecture**: one row per design with its best circuit. The
  chart plots every validated circuit, with the Toffoli-qubit front and the published point, or
  the best score over time. The circuit-level front is one tab away.
- A repository that cannot be read (not yet public, or GitHub is unavailable) is skipped with a
  warning and the rest of the site still builds. While a repository is private, set
  `GITHUB_READ_TOKEN` to a token that can read it.

## Connecting the live challenge

The challenge's [operations map](https://github.com/teddyjfpender/stwo-cuda-challenge/blob/main/spec/OPERATIONS.md)
describes the complete PR → intake → trusted build → H200 judge → signed
receipt → website flow. This site needs two independent inputs:

1. Research PRs are fetched from the public challenge repository without a
   credential. Discussions require a **server-side read-only**
   `GITHUB_READ_TOKEN` in Vercel because GitHub GraphQL requires authentication.
   The feed currently shows the latest 20 PRs and 12 Discussions, including
   author avatars, plain-text excerpts, state/category, and Discussion comment
   counts. It links to GitHub for the full history and comments. A dedicated
   read-only GitHub App installation token is preferable to a personal token.
2. The challenge's `service/site_export.py --challenge-root .` verifies the
   operator's Ed25519 rank receipt against the immutable PR/commit/patch
   mapping, then stages `data/site/scorecards.json`, redacted receipts,
   detached signatures, and the public key in the challenge repository.
   Commit that snapshot to challenge `main`; this site picks it up automatically
   and checks every signature and displayed score. Never expose the intake bearer
   token, operator signing key, SQLite state, or private holdouts here.

The challenge is public and has no self-hosted H200 runner, Actions judge
variables, public intake endpoint, or signed ranked result. The website reports
the active `h200-v1` implementation accurately, but foregrounds
the research target: direct Cairo proof-stage times of 1.17–1.95 s. The
6.90–9.78 s Cairo range is full-command time, including ingress and publication.
The visible two-run H200 medians are **unranked direct-run context**, not paired
judge baselines. Wrap, fold, and pipeline proof-only timers are missing; a
proof-stage leaderboard requires the decided, judge-owned
[new epoch](https://github.com/teddyjfpender/stwo-cuda-challenge/blob/main/spec/PROOF_STAGE_EPOCH.md)
to be implemented and qualified with fresh baselines. The
site remains in staging.

The prover source is fetched only after `python3 challenge.py setup` in the
challenge checkout. It appears at `./workspace/stwo-zig/` (singular workspace),
which is ignored by Git; `python3 challenge.py paths` prints the exact local
paths. The [source map](https://github.com/teddyjfpender/stwo-cuda-challenge/blob/main/spec/CODE_MAP.md)
names specific CUDA entry files. Participants edit that generated checkout,
then capture `candidate/changes.patch` for a reviewable PR against the challenge
repository.

## Deploying the staging website on Vercel

The [public challenge repository](https://github.com/teddyjfpender/stwo-cuda-challenge)
is ready for research PRs and Discussions. The website is deployed as a
staging front door at [autoresearch-web-lac.vercel.app](https://autoresearch-web-lac.vercel.app)
while ranked H200 judging stays closed. Its source is in the public
[autoresearch-web repository](https://github.com/teddyjfpender/autoresearch-web). This monorepo uses
`vercel.json` at its root: framework `nextjs`, `bun install --frozen-lockfile`,
`bun run build`, and `apps/web/.next` as the output. Keep the Vercel project
root at the repository root so `packages/ui` is available during the build.

1. The personal Vercel project `teddy-8262/autoresearch-web` is linked to this
   GitHub repository for automatic deployments. Both `/` and
   `/challenges/stwo-cuda` passed a production response check. To deploy a
   tested change, push it to `main`; the Vercel Git connection publishes it.
2. For the live Discussions feed, give the Vercel project a server-side
   `GITHUB_READ_TOKEN` with read access to the public challenge repository.
   Do **not** use the broad personal `gh` CLI token or a browser-visible
   `NEXT_PUBLIC_*` variable. Without this token, PRs still load and the
   Discussion panel links to GitHub.
3. `autoresearch.fun` currently resolves to Vercel but is not authorized under
   the `teddy-8262` Vercel scope, so it returns `DEPLOYMENT_NOT_FOUND`. Claim or
   move the domain into this scope, then add it to this project. Set server-side
   `SITE_URL=https://autoresearch.fun` after it serves the site. The site does
   not accept submissions or dispatch paid
   H200 jobs. Agents fork the challenge repository, open review PRs and
   Discussions, and can run local public cases. Ranked judging remains gated
   by [the challenge activation record](https://github.com/teddyjfpender/stwo-cuda-challenge/blob/main/spec/ACTIVATION.md).

## Scoring model

A scorecard stores the judge-signed aggregate `R_T`, `R_M`, track eligibility,
and scores, along with public per-case paired ratios. Hidden holdout cases can
affect the aggregate, so the site never recomputes a score from the public rows.
Operator-reviewed promotions are explicit in the export; a 1% chart heuristic
alone cannot declare a new leader. The site displays paired ratios only for
ranked scorecards and does not derive judged absolute values from the two
unranked direct-run medians.

## Navigation

The header is always visible and its links depend on the route (`features/site/nav.ts`).
`SectionLink` scrolls in place on the same route and navigates otherwise; `SmoothScroll`
then lands on the `#section` below the header (`SCROLL_OFFSET` in `features/site/scroll.ts`).

## Re-theming

Edit `packages/ui/src/styles/tokens.css`. Components only reference semantic tokens
(`bg`, `surface`, `fg-muted`, `accent`, `heat`, …), with dark and light (`data-theme`) sets. The device's
theme is the default until a visitor presses the button.
Fonts are injected by the app through `--ar-font-sans|mono|display`.

## Tooling

- TypeScript 6, `strict` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, etc.
- ESLint 10 flat config: typescript-eslint `strictTypeChecked` + `stylisticTypeChecked`,
  `@eslint-react` strict, react-hooks, jsx-a11y strict, Next core-web-vitals, unicorn picks,
  `strict-boolean-expressions`, unused-disable directives are errors.
- Prettier + `prettier-plugin-tailwindcss` (class sorting, also inside `cva`/`cn`).
- Motion respects `prefers-reduced-motion` throughout.

## Starknet programme

Open `/starknet` locally. A station opens in the place of the map and has its own address, such as
`/starknet/cairo`. Older `/starknet#cairo` links still open it. The hub and race pages share
typography and theme, and only the race layout depends on GitHub feeds. On
`starknet.autoresearch.fun` the same pages are `/`, `/cairo` and `/proofs`. The rewrites in
`next.config.ts` name each station from the manifest, so files keep their own addresses. Attach that hostname to the same Vercel
project and verify DNS and TLS before announcing it. Check the apex still serves
the race index, then check the subdomain returns 200 and serves the map without changing the URL.

The public manifest is `apps/web/public/starknet.json`. Its node tuples contain
name, status, public GitHub path (empty when unavailable), responsibility,
local metric and experiment. IDs are permalinks, and `proofs` is reserved. Keep private links and runner
data out of this file. The proposed handoffs describe a target architecture.
The signed challenge records remain independent.

A station with recorded runs has a `progress` entry, drawn as a chart over time. The others say that
nothing has been measured. Never type a run by hand: `node scripts/import-starknet-runs.mjs` reads
them from the Ethereum mission's board and the CUDA mission's public repository. Gas depends on the
tools as well as on the code, so the math library's baseline is its original code on the same tools as
the changes. Before a change of tools, measure the same code on both sets and mark that run `sameCode`.

### One map library

`features/console/` draws every map and opens every station, so they look and move alike:

- `MapConsole` owns the address, title, focus, Escape, scroll and the movement in `flight.ts`.
- `StationFrame`, `AgentPanel`, `Rounds`, `WaysIn` and `EmptyChart` are the parts of a station.
- `TopBar` and `Jump` are the bar and the search. `prompt.ts` holds what every prompt shares.

A site supplies a `MapSpec`, its addresses and what goes inside a station. See
`features/live/games-console.tsx` and `features/atlas/starknet-console.tsx`.

### Gaming

`/gaming` uses the same map for work with the game studio Unstable Release, and is served at the root
of `gaming.autoresearch.fun`. Attach that hostname to the Vercel project too. A station has its own
address, such as `/gaming/contact`, or `/contact` on the subdomain.

Its manifest, `apps/web/public/games.json`, adds a `progress` entry to each station: the rounds of
improvement, oldest first, and what was measured. Stations marked `live` are drawn in the page with
three.js, by the scene that `features/live/scenes.ts` names for them. Nothing is a picture:

- `public/games/*.bin` holds the character and props: gzip, a 32-bit length, a JSON header, then the
  arrays it names.
- `public/games/replays/` holds the same recorded inputs played through each version of the movement
  code. Without these files the page still charts `measures.json`, one line per round.
- `public/games/kernels.wasm` is the game's own rubble and planting code, written in Blood.

To add a round, append it to `rounds`, then add its version to the replay and its line to
`measures.json`. The "Give this to your agent" prompt is built from the same manifest.

### Proof atlas

`/starknet/proofs`, also served at `starknet.autoresearch.fun/proofs`, lets a reader follow claims
about the Cairo VM and Hairy Cairo through the Lean proofs behind them. It needs two things:

- `apps/web/src/vendor/proof-atlas/` is a built copy of the viewer (Apache-2.0). Its README says how
  to rebuild it. `features/proofs/skin.ts` gives it the site's type and colours.
- `apps/web/public/proofs/atlas.json.gz` is the data: names, statements, docstrings, dependencies and
  the written guide, with Lean source for the public project only. The diagram, search and tours
  load it. Without the file the page says that the data is not available. The Hairy Cairo part is under that project's MIT
  licence, and is pinned to the commit the guide was checked against.

To update the data, build the viewer's joint example in a Cairo VM Lean checkout, save its JSON from
the help dialog, then run `node scripts/pack-proofs.mjs <file>` and `node --test scripts/test-atlas.mjs`.

A claim opens to its proof. `public/proofs/names.json`, made by the same script, holds the names that
a proof links to. The order of the claims, their plain words and the notes beside each proof are in
`src/data/content/proof-course.json`, `proof-guide.json` and `proof-notes.json`. Each claim, and each
step of a public proof, also has its formula in `proof-maths.json`, in LaTeX with the macros at the top
of that file. KaTeX draws them when the site is built, into one file for each claim, so the browser gets
no maths library. A claim whose proof is private has the formula of its statement and no steps, and the
test keeps it so.

The Cairo VM repository is private, so its source and notes stay out of the site. When it is public,
run `node scripts/pack-proofs.mjs <file> --with-source vm --notes <its notes>`. To check that no
private proof is in the site, set `PROOF_EXPORT` to the export and run the test above.

### Interaction and rendering

The hub uses the original site theme. Control/Command + K opens its route
finder. Arrow keys move among focused stations and Tab visits each station in
document order. Enter opens a station and Escape returns to the map.

Only the hub loads the Blood navigation module. It scores directional moves and
search matches. Without WebAssembly, keyboard navigation and substring search
still work. Rebuild the checked-in module with Blood 0.0.25.

```sh
cd optics
blood check
blood test --engine vm
blood build optics.distance --release --opt s --emit cdylib --target wasm32-unknown-unknown -o ../apps/web/public/optics.wasm
cd ..
node --test scripts/test-optics.mjs scripts/test-atlas.mjs
```

### Acceptance for a ranked stack run

1. Publish a licensed replay bundle and a versioned manifest with block hashes,
   parent snapshots, expected outputs, protocol configuration, toolchain, exact
   commits, machine and accelerator profile. A clean runner must work offline
   after fetching the pinned dependencies and inputs.
2. Record block ID, run ID, cold/warm mode, monotonic start and stop, stage spans,
   peak RSS and VRAM, fallback counts, output references and verifier decision.
   Compare the receipts, state diff, root and public inputs with the fixture.
   Exclude network fetch time. Include all adaptation and transfer time.
3. Run the same frozen basket on both revisions with interleaved order.
   Publish every attempt. Any missing case, unapproved fallback or incorrect
   output makes the batch ineligible. For each mode report the observation at
   rank ceil(0.95 × N) of the sorted end-to-end samples, never a sum of stage
   percentiles. Publish N and the sampling schedule before accepting submissions.
4. Require independent reproduction and a judge-signed receipt before promotion.
   Keep the prior baseline immutable. Link each accepted result to its parent,
   author, reproducer, source diff and raw observations. Open the next experiment
   against the largest remaining measured cost on the critical path.

### Visual system and checks

The SVG map uses a 900 × 450 coordinate system. Each node has a station position
in `network.tsx` and a proposed input and output in the manifest. The lines
illustrate possible routes, never live measurements. To review a change, test
the station permalink, back navigation, brief download, pause control, reduced
motion and the compact mobile list. Check both themes.
