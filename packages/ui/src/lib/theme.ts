export type Theme = "dark" | "light"

export interface ThemeStore {
  get: () => Theme
  subscribe: (listener: () => void) => () => void
}

declare global {
  interface Window {
    arTheme?: ThemeStore
  }
}

/**
 * Keeps one theme for the site and all its subdomains, and keeps `<html data-theme>` true to it. It is
 * the theme of the visitor's device until they choose one with the button.
 *
 * It runs in `<head>` from its own source text, so it can use nothing from outside its body. It
 * stays for as long as the page does, because others change the attribute too: React clears `<html>`
 * and writes it again when it rebuilds a page, and the browser can show a page that it kept, or
 * made ready, while the other theme was on.
 */
export function startTheme(): ThemeStore {
  const html = document.documentElement
  // The same as --ar-bg in tokens.css, for the bars that a phone draws around the page.
  const paper = { light: "#ebe9e5", dark: "#100f0e" }
  const listeners = new Set<() => void>()
  /** Cookies and storage can each be refused. The choice then lasts as long as the page. */
  const attempt = (run: () => string | null | undefined): Theme | null => {
    try {
      const value = run()
      return value === "light" || value === "dark" ? value : null
    } catch {
      return null
    }
  }
  // Subdomains do not share storage, but they do share the cookie.
  const stored = () =>
    attempt(() => /(?:^|; )ar-theme=(light|dark)/.exec(document.cookie)?.[1]) ??
    attempt(() => localStorage.getItem("ar-theme"))
  let chosen = stored()
  const device = window.matchMedia("(prefers-color-scheme: dark)")
  const get = () => chosen ?? (device.matches ? "dark" : "light")
  let shown = get()

  const keep = (theme: Theme) => {
    attempt(() => {
      localStorage.setItem("ar-theme", theme)
      return null
    })
    attempt(() => {
      const site = window.location.hostname.split(".").slice(-2).join(".")
      // A cookie for this host alone would hide the shared one.
      document.cookie = "ar-theme=;path=/;max-age=0"
      document.cookie = `ar-theme=${theme};path=/;max-age=31536000;samesite=lax;domain=${site}`
      return null
    })
  }

  const show = () => {
    const theme = get()
    let bars = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (bars === null) {
      bars = document.createElement("meta")
      bars.name = "theme-color"
      document.head.append(bars)
    }
    bars.content = paper[theme]
    if (html.dataset["theme"] === theme) return
    // Every colour changes in one frame: none of them may start a transition of its own.
    const still = document.createElement("style")
    still.textContent = "*,::before,::after{transition:none!important}"
    document.head.append(still)
    html.dataset["theme"] = theme
    // Reading the layout settles the new colours before transitions are allowed again.
    html.getBoundingClientRect()
    still.remove()
  }

  const update = () => {
    if (get() === shown) return
    shown = get()
    show()
    for (const listener of listeners) listener()
  }
  const set = (next: Theme) => {
    keep(next)
    chosen = next
    update()
  }
  /** Takes over what was chosen in another tab, or on another subdomain. */
  const follow = () => {
    chosen = stored() ?? chosen
    update()
  }

  if (chosen !== null) keep(chosen)
  show()
  device.addEventListener("change", update)
  new MutationObserver(show).observe(html, { attributeFilter: ["data-theme"] })
  for (const event of ["pageshow", "focus", "storage"]) window.addEventListener(event, follow)
  for (const event of ["visibilitychange", "prerenderingchange"])
    document.addEventListener(event, follow)
  // The button is on the screen before the site's own scripts have run, so its press is taken here.
  document.addEventListener("click", ({ target }) => {
    if (target instanceof Element && target.closest("[data-theme-toggle]") !== null)
      set(get() === "dark" ? "light" : "dark")
  })
  if ("cookieStore" in window) window.cookieStore.addEventListener("change", follow)

  return {
    get,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** Inline in `<head>`, so the theme is right before the first paint. */
export const themeInitScript = `window.arTheme=(${startTheme.toString()})()`
