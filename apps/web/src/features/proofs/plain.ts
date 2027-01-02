/** What the viewer says in the words of the tool that made its data, and how this page says it. */
const PLAIN: readonly (readonly [RegExp, string])[] = [
  [/^No indexed theorem or axiom appears in this body\./, "This proof uses no other claim."],
  [/^This type mentions no other indexed declaration\./, "The statement names nothing else here."],
  [/^No other indexed declaration appears here\./, "It names nothing else in the atlas."],
  [/^No indexed declaration cites this one\./, "Nothing else in the atlas uses this."],
  [
    / External constants and axioms can still matter\.$/,
    " It can still use definitions and Lean’s own library.",
  ],
  [
    /^A leaf can still rely on external constants or axioms\.$/,
    "It can still use definitions and Lean’s own library.",
  ],
  [
    /^Follow theorem and axiom references in the body\./,
    "Lines lead to the claims that the proof uses.",
  ],
  [
    /^Follow names used in the type, including its hypotheses\./,
    "Lines lead to the names in the statement.",
  ],
  [
    /^Follow references from the body, the statement or both\./,
    "Lines lead to every name that it uses.",
  ],
  [
    /^Follow links in reverse to declarations that cite this one\./,
    "Lines lead to what uses this.",
  ],
  [/ more at root\.$/, " more not drawn."],
  [/^Each numbered step follows a proof reference\./, "Each step is used by the one before it."],
  [/^Theorems and axioms in the body$/, "Claims that the proof uses"],
  [/^Body and statement references$/, "Every name that it uses"],
  [/^Declarations that cite this one$/, "What uses this"],
  [/^Statement references/, "Names in the statement"],
  [/^Other body references/, "Other names in the proof"],
  [/^External constants/, "From Lean’s library"],
  [/^These names fall outside.*$/, "These are not in the atlas. Most come with Lean."],
  [/^Transitive axioms/, "Axioms it rests on"],
  [/^Proof references$/, "Claims it uses"],
  [/^Statement$/, "In the statement"],
  [/^All references$/, "Every name"],
  [/^(\d+) per node$/, "$1 per box"],
  [/^Read Lean$/, "Read it"],
]

/** Rewrites the viewer's own labels. Its data and its drawings are left alone. */
export function inPlainWords(app: Element) {
  const places = app.querySelectorAll(".map > nav, .context, .foot, .legend, aside")
  for (const place of places) {
    const walk = document.createTreeWalker(place, NodeFilter.SHOW_TEXT)
    while (walk.nextNode() !== null) {
      const { currentNode: node } = walk
      const text = node.nodeValue ?? ""
      const [from, to] = PLAIN.find(([words]) => words.test(text)) ?? []
      if (from === undefined || to === undefined) continue
      let plain = text.replace(from, to)
      // One note is made of two of these.
      for (const [other, words] of PLAIN) if (other !== from) plain = plain.replace(other, words)
      node.nodeValue = plain
    }
  }
}

/** In map units: the size of a Lean name in a box, and how wide one of its letters is. */
const NAME = { size: 14, letter: 8.4, room: 174 }

/** Shows the end of each Lean name, large enough to read. The whole name is in the box's title. */
export function shortNames(app: Element) {
  for (const box of app.querySelectorAll(".diagram .station")) {
    const label = box.querySelector(
      ':scope > .paper > .smallLabel, :scope > [font-family="monospace"]',
    )
    const [whole = ""] = (box.querySelector("title")?.textContent ?? "").split(" · ")
    const name = whole.split(".").at(-1) ?? ""
    if (label === null || name === "") continue
    const card = Number(box.querySelector(".routeCard")?.getAttribute("width") ?? NAME.room + 28)
    // A wide card has its line's name at the right.
    const room = card - (box.querySelector('[text-anchor="end"]') === null ? 28 : 176)
    const most = Math.floor(room / NAME.letter)
    label.setAttribute("style", `font-size: ${String(NAME.size)}px`)
    label.textContent = name.length > most ? `${name.slice(0, most - 1)}…` : name
  }
}
