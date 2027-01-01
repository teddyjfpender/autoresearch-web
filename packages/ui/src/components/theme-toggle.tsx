"use client"

import { Moon, Sun } from "lucide-react"

import { useTheme } from "../hooks/use-theme"
import { cn } from "../lib/cn"

/** lib/theme.ts hears its press, so that it works before the rest of the page does. */
export function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme()
  return (
    <button
      type="button"
      data-theme-toggle=""
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "relative inline-flex size-10 cursor-pointer items-center justify-center overflow-hidden rounded-full text-fg-muted transition-colors hover:bg-surface hover:text-fg",
        className,
      )}
    >
      {/* The server does not know the theme, so the page's own styles choose the icon. */}
      <Sun className="size-4 dark:hidden" />
      <Moon className="hidden size-4 dark:block" />
    </button>
  )
}
