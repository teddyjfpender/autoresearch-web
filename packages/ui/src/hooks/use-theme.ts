"use client"

import { useCallback, useSyncExternalStore } from "react"

export type Theme = "dark" | "light"

const STORAGE_KEY = "ar-theme"
const COOKIE = ";path=/;max-age=31536000;samesite=lax;domain="
const listeners = new Set<() => void>()

function readTheme(): Theme {
  return document.documentElement.dataset["theme"] === "dark" ? "dark" : "light"
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Theme lives on `<html data-theme>`; this hook reads and writes it. Pair it with
 * `themeInitScript` in the document head to avoid a flash on load.
 */
export function useTheme(): { theme: Theme; setTheme: (theme: Theme) => void; toggle: () => void } {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as const)

  const setTheme = useCallback((next: Theme) => {
    const apply = () => {
      document.documentElement.dataset["theme"] = next
      try {
        localStorage.setItem(STORAGE_KEY, next)
        // Subdomains do not share storage, but they do share this cookie.
        document.cookie = `${STORAGE_KEY}=${next}${COOKIE}${window.location.hostname.split(".").slice(-2).join(".")}`
      } catch {
        // Storage can be unavailable (private mode); the theme still applies for this visit.
      }
      for (const listener of listeners) listener()
    }
    if ("startViewTransition" in document) document.startViewTransition(apply)
    else apply()
  }, [])

  const toggle = useCallback(() => {
    setTheme(readTheme() === "dark" ? "light" : "dark")
  }, [setTheme])

  return { theme, setTheme, toggle }
}

/** Inline in `<head>` so the stored theme applies before first paint. */
export const themeInitScript = `try{var k="${STORAGE_KEY}",m=document.cookie.match(/(?:^|; )ar-theme=(light|dark)/),t=m?m[1]:localStorage.getItem(k);if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;if(!m)document.cookie=k+"="+t+"${COOKIE}"+location.hostname.split(".").slice(-2).join(".")}}catch(e){}`
