"use client"

import { useSyncExternalStore } from "react"

import { startTheme, type Theme, type ThemeStore } from "../lib/theme"

/** A page that Next.js sends without the layout has no script in its head, so it starts here. */
const store: ThemeStore | null =
  typeof window === "undefined" ? null : (window.arTheme ??= startTheme())

const subscribe = (listener: () => void) =>
  store?.subscribe(listener) ??
  (() => {
    // There is nothing to follow on the server.
  })

/** The theme of the page. Put `themeInitScript` in the document head, or it shows late. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribe,
    () => store?.get() ?? "light",
    () => "light" as const,
  )
}
