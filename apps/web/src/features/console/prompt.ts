export const SITE = "https://autoresearch.fun"

/** One message from parts with headings, leaving out the parts that have nothing to say. */
export const writePrompt = (opening: string, sections: Readonly<Record<string, string>>) =>
  [
    opening,
    ...Object.entries(sections).flatMap(([heading, body]) =>
      body === "" ? [] : [`## ${heading}\n${body}`],
    ),
  ].join("\n\n")

export const list = (items: readonly string[]) => items.map((item) => `- ${item}`).join("\n")

/** The same four everywhere. Each site names what must hold still and what a change can cost. */
export const rules = (fixed: string, cost: string) =>
  `1. Reproduce the current result before you change anything.
2. Change one thing at a time. Keep the ${fixed} fixed.
3. Report what got worse, and what the change costs in ${cost} on named hardware.
4. Never tune against the check. If you find a wrong result that still passes, report that instead.`

export const handIn = (report: string, issue: string | undefined) =>
  `${report} Show it to me before you post anything. When I agree, draft it here:\n${issue?.split("&body=")[0] ?? ""}`
