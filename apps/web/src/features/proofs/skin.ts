/** The colours the atlas file gives its lines, and the site's name for each. */
export const LINES = {
  e32017: "--line-central",
  "003688": "--line-piccadilly",
  ee7c0e: "--line-overground",
  "00782a": "--line-district",
  "6950a1": "--line-elizabeth",
  "9b0056": "--line-metropolitan",
  "00a4a7": "--line-dlr",
  "111111": "--ar-fg",
}

/** The viewer's own colours for the branches of a dependency diagram, in the same order. */
const BRANCHES = {
  e73832: "--line-central",
  "1062c9": "--line-piccadilly",
  e99405: "--line-overground",
  "009568": "--line-district",
  "8051c8": "--line-elizabeth",
  d33285: "--line-metropolitan",
  "1789a7": "--line-dlr",
  "8f6030": "--ar-fg",
}

const COLORS = Object.entries({ ...LINES, ...BRANCHES })

/** On light paper, letters on these two lines are dark. Every other line takes paper letters. */
const PALE = new Set(["--line-overground", "--line-dlr"])

/**
 * Worn by the viewer inside its shadow root. The viewer sets its palette inline, so each token needs
 * `!important`. The site's own properties reach in, so a theme change needs nothing more.
 */
export const SKIN = `
.app {
  --page: var(--ar-bg) !important;
  --paper: var(--ar-bg-raised) !important;
  --panel: var(--ar-bg-raised) !important;
  --raised: var(--ar-bg-raised) !important;
  --ink: var(--ar-fg) !important;
  --label: var(--ar-fg) !important;
  --secondary: var(--ar-fg-muted) !important;
  --rule: var(--ar-line-strong) !important;
  --grid: var(--ar-line) !important;
  --soft: var(--ar-surface) !important;
  --faint: var(--ar-surface-strong) !important;
  --hover: var(--ar-surface-strong) !important;
  --accent: var(--ar-accent) !important;
  --inverse: var(--ar-accent-fg) !important;
  --link: var(--ar-accent) !important;
  --violet: var(--ar-fg-muted) !important;
  --good: var(--ar-good) !important;
  --bad: var(--ar-bad) !important;
  --positive: var(--ar-accent-soft) !important;
  --negative: color-mix(in oklab, var(--ar-bad) 12%, transparent) !important;
  --focus: var(--ar-accent) !important;
  --scrim: #0009 !important;
  --shadow: 0 24px 90px #0005 !important;
  --chrome: var(--ar-bg);
  ${COLORS.map(([hex, name]) => `--r${hex}: var(${name}) !important;`).join("\n  ")}
  ${COLORS.map(([hex, name]) => `--t${hex}: var(${PALE.has(name) ? "--on-pale" : "--ar-bg"}) !important;`).join("\n  ")}
  --on-pale: var(--ar-fg);
  /* The colour of a line that is set back, mixed with the paper so that nothing shows through it. */
  --quiet: color-mix(in oklab, var(--ar-fg) 24%, var(--ar-bg-raised));
}
.app[data-theme="dark"] {
  --on-pale: var(--ar-bg);
}

/* The site's type. Map labels are measured in the viewer's narrower face, so they are set smaller. */
.app,
.diagram,
.diagram .key,
.diagram .more,
.badge,
.bank small,
.cell.conflict {
  font-family: var(--ar-font-sans);
}
code,
pre,
kbd,
.cells,
.diagram .smallLabel {
  font-family: var(--ar-font-mono);
}
/* Lean has the colours it has under "Read". */
pre, pre code { font-family: var(--lean-font); }
pre [data-kind="keyword"] { color: var(--lean-keyword); font-weight: 650; }
pre [data-kind="tactic"] { color: var(--lean-tactic); }
pre [data-kind="type"] { color: var(--lean-type); }
pre [data-kind="def"] { color: var(--lean-def); font-weight: 650; }
pre [data-kind="ctor"] { color: var(--lean-ctor); }
pre [data-kind="number"] { color: var(--lean-number); }
pre :is([data-kind="bound"], [data-kind="sign"]) { color: var(--lean-ink); }
pre [data-kind="comment"] { color: var(--lean-comment); }
.label {
  font-size: 15.6px;
}
.diagram.compact .station > .shortLabel {
  font-size: 26px;
}
.dialTitle {
  font-size: 25px;
}

/* A box off the path under the pointer goes quiet by its colours and stays whole, so no rail shows
   through it. The viewer also fades boxes in and out as it draws, and \`!important\` outranks that. */
.station {
  opacity: 1 !important;
  transition: none;
}
.diagram .track.quiet {
  opacity: 1;
}
.track {
  transition: none;
}
.diagram .track.quiet .rail {
  stroke: var(--quiet);
}
.diagram .station.quiet .paper > rect {
  fill: var(--paper);
  stroke: var(--quiet);
}
.diagram .station.quiet .paper > text {
  fill: var(--secondary);
}
.diagram .station.quiet .paper > g > rect {
  fill: var(--quiet);
}
.diagram .station.quiet .paper > g > text {
  fill: var(--ink);
}

/* The page has the claim and its Lean under "Read", and the steps of a tour beside the diagram. */
.tabs :is([data-tab="claim"], [data-tab="lean"]),
:host([data-tour]) :is(.panel, .map > .legend, .story > .space, .story > .steps) {
  display: none;
}

.tourMap .station:not(.onRoute) :is(.label, .key) {
  fill: var(--quiet);
}
.tourMap .station:not(.onRoute) circle {
  stroke: var(--quiet);
}
/* The path under the pointer, drawn once more over the quiet lines it shares its way with. */
.lit {
  pointer-events: none;
}

/* The page reads the claim out already, beside the diagram or under "Read". */
.summary,
.boundary,
.panel > .illustration,
.previewLogic {
  display: none;
}

/* The page around the viewer has the title, the way back, the theme, the tours and the search. */
header,
.modes,
.panel > .route,
[data-act="back"],
[data-act="sheetBack"],
[data-act="exitTour"] {
  display: none !important;
}
.app {
  --radius: 5px;
  grid-template-rows: minmax(0, 1fr) !important;
  background: transparent;
}
.shell,
.illustration,
.clause {
  border-radius: 5px;
}
.summary,
.story p {
  font-size: 15px;
}
.panel {
  padding: 1.1rem 1.25rem 1.5rem;
}
.story {
  padding: 1rem 1.25rem;
}
/* The bar over the viewer has the claim's name, and a heading here is only for screen readers. */
.panel h1 {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  overflow: hidden;
  clip-path: inset(50%);
}
.tabs button,
.tiny,
.related button {
  font-size: 13px;
}

/* A dialog covers the page, as the site's own do. The viewer shows it in the browser's top layer. */
.dialog[popover] {
  position: fixed;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  border: 0;
  background: var(--scrim);
  color: var(--ink);
  visibility: visible;
  pointer-events: auto;
}
/* The site sets the theme, and its map is drawn from the one atlas that this page is about. */
.shell > h3:has(+ .preferences),
.preferences,
.jsonIO [data-act="load"],
.jsonIO + .note {
  display: none;
}
/* The same plain cross as in the site's own dialogs, and only one of them. */
.shell .closer button {
  border: 0;
  background: none;
}
input[type="search"]::-webkit-search-cancel-button {
  display: none;
}
.shell:has([data-tour]) {
  width: min(920px, 100%) !important;
}
@media (min-width: 900px) {
  .shell:has([data-tour]) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 28px;
  }
  .shell:has([data-tour]) > :not(.tourOption) {
    grid-column: 1 / -1;
  }
  .shell:has([data-tour]) > :is(h2, .closer) {
    grid-row: 1;
  }
  .shell:has([data-tour]) > .closer {
    justify-self: end;
  }
}

/* The list at the left, and the drawing beside it. The page has the words, so they are not here twice. */
@container (min-width: 741px) {
  main {
    grid-template-columns: 18rem minmax(0, 1fr);
  }
  aside {
    order: -1;
    border: 0;
    border-right: 1px solid var(--ar-line);
  }
  .map {
    overflow: visible;
  }
  .bar {
    position: absolute;
    z-index: 2;
    top: 10px;
    right: var(--edge);
    min-height: 0;
    padding: 0;
    border: 0;
    background: none;
  }
  .toggle button svg {
    display: block;
  }
  .toggle button span {
    display: none;
  }
  .map > nav {
    flex-wrap: nowrap;
    padding: 11px 9.5rem 0 var(--edge);
  }
  .map > nav select {
    flex: 0 1 auto;
    min-width: 0;
  }
  .context {
    min-height: 34px;
    padding: 8px var(--edge) 2px;
    font-size: 13px;
  }
  /* On a tour there is no row above it, so it shares its line with the layout switch. */
  .map > nav[hidden] + .context {
    min-height: 54px;
    padding-right: 13rem;
  }
  .foot {
    padding: 6px var(--edge) 10px;
  }
  /* Help says what its marks mean, and the room it took lets the boxes be larger. */
  .map > .legend {
    display: none;
  }
}
/* Once landed, the diagram draws the way the charts do. */
@keyframes draw-line {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0);
  }
}
@media (prefers-reduced-motion: no-preference) {
  :host(:not([data-still])) .layer {
    animation: draw-line var(--chart-for) cubic-bezier(0.25, 1, 0.5, 1) var(--chart-at) backwards;
  }
}
`
