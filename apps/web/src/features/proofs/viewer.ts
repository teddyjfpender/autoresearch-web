import type { Atlas } from "@/vendor/proof-atlas/index"
import type { mount as Mount } from "@/vendor/proof-atlas/view"

import { claimsOf, readPlace, type Claim } from "./claim"
import { SKIN } from "./skin"

const DATA = "/proofs/atlas.json.gz"

async function loadAtlas(): Promise<Atlas> {
  const response = await fetch(DATA)
  if (!response.ok) throw new Error(`No file at ${DATA}`)
  const file = await response.blob()
  // Some hosts unpack a .gz file on the way, so look at the bytes and not the name.
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const packed = first === 0x1f && second === 0x8b
  const body = packed ? file.stream().pipeThrough(new DecompressionStream("gzip")) : file.stream()
  return (await new Response(body).json()) as Atlas
}

const siteTheme = () => (document.documentElement.dataset["theme"] === "dark" ? "dark" : "light")

/** The console follows this event, and the viewer does not listen to it. */
const tellConsole = () => window.dispatchEvent(new HashChangeEvent("hashchange"))
/** The viewer and the console both follow this one. */
const tellAll = () => window.dispatchEvent(new PopStateEvent("popstate"))

/** Opens an address of this page as a link would, in one step that the back button can undo. */
export function travel(href: string) {
  window.history.pushState(null, "", href)
  tellAll()
}

/** The viewer redraws its panel after each step, so put the focus back on the button just pressed. */
function keepFocus(root: ShadowRoot, target: EventTarget | null) {
  const button = target instanceof Element ? target.closest("[data-act]") : null
  const act = button?.getAttribute("data-act")
  if (act == null) return
  requestAnimationFrame(() => {
    if (root.activeElement !== null || root.querySelector(".dialog") !== null) return
    const same = `[data-act="${CSS.escape(act)}"]`
    const next = act === "tourNext" ? `${same}, [data-act="finishTour"]` : same
    root.querySelector<HTMLElement>(next)?.focus({ preventScroll: true })
  })
}

let groups = 0
/** One of a set is open at a time, as on the rest of the site. Any the viewer opens together stay. */
function groupAccordions(app: Element) {
  for (const item of app.querySelectorAll("details:not([name])")) {
    const set = [...(item.parentElement?.children ?? [])].filter(
      (other) => other instanceof HTMLDetailsElement,
    )
    if (set.filter((other) => other.open).length > 1) continue
    const name = set.find((other) => other.name !== "")?.name ?? `set-${String((groups += 1))}`
    for (const other of set) other.name = name
  }
}

/** What the viewer showed, as it will stand in a claim that is being covered. */
interface Picture {
  hang: (slot: HTMLElement) => void
}

/**
 * The atlas's own viewer, mounted once and kept. Its element moves from claim to claim with the
 * reader, and leaves a picture of itself behind in a claim that is being covered. Between claims it
 * waits on a shelf, out of sight, where its dialogs still open.
 */
function createViewer() {
  const host = document.createElement("div")
  host.className = "claim-view"
  const root = host.attachShadow({ mode: "open" })
  const skin = new CSSStyleSheet()
  skin.replaceSync(SKIN)
  root.adoptedStyleSheets = [skin]
  /** The viewer's own styles, kept so that a picture of it need not read them again. */
  const own = new CSSStyleSheet()

  const gone = new AbortController()
  const { signal } = gone
  const listeners = new Set<() => void>()
  let state: "waiting" | "loaded" | "failed" = "waiting"
  let loading: Promise<void> | null = null
  let mount: typeof Mount | null = null
  let atlas: Atlas | null = null
  let claimOf: ((id: string) => Claim | undefined) | null = null
  let view: ReturnType<typeof Mount> | null = null
  let shelf: HTMLElement | null = null
  /** The fragment the viewer shows. */
  let shown = ""
  /** True while the viewer follows the address, and not the other way round. */
  let following = false
  let picture: Picture | null = null
  let pictureAgain = 0
  /** What had the focus when a dialog was opened from outside the viewer. */
  let opener: HTMLElement | null = null

  const find = (query: string) => root.querySelector<HTMLElement>(query)
  const change = (next: typeof state) => {
    state = next
    for (const listener of listeners) listener()
  }
  const isMoving = () => document.querySelector(".console[data-moving]") !== null

  function takePicture(): Picture | null {
    const app = find(".app")
    if (app === null) return null
    const copy = document.createElement("div")
    copy.className = "claim-view"
    copy.dataset["still"] = ""
    const inside = copy.attachShadow({ mode: "open" })
    inside.adoptedStyleSheets = [own, skin]
    inside.append(app.cloneNode(true))
    inside.querySelector(".dialog")?.remove()
    const scrolled = find("aside")?.scrollTop ?? 0
    return {
      hang(slot) {
        slot.append(copy)
        inside.querySelector("aside")?.scrollTo({ top: scrolled, behavior: "instant" })
      },
    }
  }
  const keepPicture = () => {
    picture = takePicture()
  }

  /** A claim that has just been chosen, by the reader or by the viewer as it follows a branch. */
  function chosen() {
    const { hash, pathname, search } = window.location
    shown = hash
    if (following) return
    // The viewer has gone to its own map. This page has one already.
    if (readPlace(hash)?.overview === true)
      window.history.replaceState(window.history.state, "", pathname + search)
    tellConsole()
    window.clearTimeout(pictureAgain)
    if (isPlaying()) pictureAgain = window.setTimeout(keepPicture, 1200)
  }
  const isPlaying = () => find('[data-act="play"]')?.textContent === "Pause"

  /** Its dialogs cover the page as the site's own do, and not only the viewer's part of it. */
  function dialogs() {
    const dialog = find(".app > .dialog")
    if (dialog === null) {
      if (host.dataset["dialog"] === undefined) return
      delete host.dataset["dialog"]
      const isLost = document.activeElement === document.body || document.activeElement === host
      if (isLost && root.activeElement === null) opener?.focus({ preventScroll: true })
      opener = null
      return
    }
    host.dataset["dialog"] = ""
    if (dialog.matches(":popover-open")) return
    dialog.popover = "manual"
    dialog.showPopover()
    // The viewer focuses a dialog as it makes it, which the hidden shelf does not allow.
    if (!dialog.contains(root.activeElement))
      dialog
        .querySelector<HTMLElement>(
          dialog.querySelector("input[type=search]") === null ? "button" : "input[type=search]",
        )
        ?.focus()
  }

  function start() {
    if (view !== null || mount === null || atlas === null || host.parentElement === null) return
    // In a claim that has already landed, the diagram need not wait for the panels.
    if (host.parentElement !== shelf) host.style.setProperty("--chart-at", "0ms")
    const { hash, href } = window.location
    const before: unknown = window.history.state
    view = mount(host, atlas, { syncHash: true, theme: siteTheme(), onSelect: chosen })
    host.dataset["ready"] = ""
    own.replaceSync(root.querySelector("style")?.textContent ?? "")
    // The viewer writes an address as it starts. The map keeps its own.
    if (readPlace(hash) === null) window.history.replaceState(before, "", href)
    shown = window.location.hash
    const app = find(".app")
    if (app !== null) {
      new MutationObserver(dialogs).observe(app, { childList: true })
      new MutationObserver(() => {
        groupAccordions(app)
      }).observe(app, { childList: true, subtree: true })
      groupAccordions(app)
    }
    const note = () => {
      shown = window.location.hash
    }
    root.addEventListener(
      "click",
      (event) => {
        note()
        keepFocus(root, event.target)
      },
      { signal },
    )
    root.addEventListener("change", note, { signal })
    // These two stand on either side of the viewer's own listener.
    window.addEventListener(
      "popstate",
      () => {
        following = false
        note()
      },
      { signal },
    )
  }
  root.addEventListener("click", keepPicture, { capture: true, signal })
  window.addEventListener(
    "popstate",
    () => {
      following = true
      keepPicture()
    },
    { capture: true, signal },
  )
  // Until the viewer is there, nothing else clears this.
  window.addEventListener(
    "popstate",
    () => {
      if (view === null) following = false
    },
    { signal },
  )

  function load() {
    loading ??= Promise.all([import("@/vendor/proof-atlas/view"), loadAtlas()])
      .then(([code, data]) => {
        if (signal.aborted) return
        mount = code.mount
        atlas = data
        claimOf = claimsOf(data)
        // Starting takes a moment, which would hold up a movement. The claim starts it once landed.
        if (!isMoving()) start()
        change("loaded")
      })
      .catch((error: unknown) => {
        if (signal.aborted) return
        console.error(error)
        loading = null
        change("failed")
      })
    return loading
  }

  /** The viewer listens on the window, so keys that are not for it stop here. */
  function onKey(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const inField = event
      .composedPath()
      .some((item) => item instanceof Element && item.matches("dialog, input, textarea, select"))
    const inViewer = event.target === host
    if (inField) {
      if (!inViewer) event.stopPropagation()
    } else if (host.dataset["dialog"] !== undefined) return
    else if (event.key === "/") {
      event.preventDefault()
      event.stopPropagation()
      void press("search")
    } else if (host.parentElement === shelf) event.stopPropagation()
  }
  document.addEventListener("keydown", onKey, { signal })

  /** Presses one of the viewer's own buttons, which the page shows in places of its own. */
  async function press(act: string) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await load()
    start()
    find(`[data-act="${act}"]`)?.click()
  }

  return {
    load: () => void load(),
    press: (act: string) => void press(act),
    state: () => state,
    claim: (id: string) => claimOf?.(id),
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    shelve(element: HTMLElement) {
      shelf = element
      if (host.parentElement === null) element.append(host)
    },
    /** Brings the viewer to a claim. `id` is the claim that it leaves, if there is one. */
    enter(slot: HTMLElement) {
      const from = host.parentElement
      if (from === slot) return
      slot.querySelector(":scope > [data-still]")?.remove()
      const left = from?.isConnected === true ? from.dataset["claim"] : undefined
      if (view !== null && from !== null && left !== undefined) {
        const still = view.selected === left ? takePicture() : picture
        still?.hang(from)
      } else shown = ""
      host.style.cssText = ""
      slot.append(host)
      // The edge that uncovers the next claim draws it as well.
      if (left !== undefined) for (const animation of root.getAnimations()) animation.finish()
    },
    /** Shows what the address names, now that the page has moved there. */
    follow() {
      if (view !== null && window.location.hash !== shown) tellAll()
    },
    landed() {
      void load().then(() => {
        if (!isMoving()) start()
      })
    },
    /** Back to the shelf, once the claim has left the page. */
    leave(slot: HTMLElement) {
      const { width, height } = host.getBoundingClientRect()
      queueMicrotask(() => {
        if (host.parentElement !== slot || slot.isConnected) return
        // On a tour, the viewer writes its address again when its size changes. So it keeps the size.
        host.style.cssText = `right: auto; bottom: auto; width: ${String(width)}px; height: ${String(height)}px`
        if (shelf === null) host.remove()
        else shelf.append(host)
      })
    },
    pause() {
      if (isPlaying()) find('[data-act="play"]')?.click()
    },
    /** The viewer has no call to change its theme, so this presses the button that the skin hides. */
    matchTheme() {
      const app = find(".app")
      if (app !== null && app.dataset["theme"] !== siteTheme()) find('[data-act="theme"]')?.click()
    },
    destroy() {
      window.clearTimeout(pictureAgain)
      gone.abort()
      view?.destroy()
      host.remove()
    },
  }
}

let viewer: ReturnType<typeof createViewer> | null = null

/** There is one console on the page, and one viewer. */
export const proofViewer = () => (viewer ??= createViewer())

export function closeViewer() {
  viewer?.destroy()
  viewer = null
}
