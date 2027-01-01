"use client"

import { Button } from "@autoresearch/ui/components/button"
import { Container } from "@autoresearch/ui/components/layout"
import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"
import { cn } from "@autoresearch/ui/lib/cn"
import { ArrowLeft, ArrowUpRight, Menu, X } from "lucide-react"
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { routes } from "@/lib/routes"

import { Jump, type Destination } from "../console/jump"
import { AgentPromptDialog, type PromptChallenge } from "../participate/agent-prompt-dialog"

import { Logo } from "./logo"
import { navFor, type NavItem } from "./nav"
import { SectionLink } from "./section-link"
import { useApex } from "./use-apex"

/**
 * The section currently under the middle of the viewport. State is keyed by pathname, so a
 * route change resets it without a synchronous setState in the effect.
 */
function useActiveSection(items: readonly NavItem[], pathname: string): string | null {
  const [state, setState] = useState<{ pathname: string; id: string } | null>(null)
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const { id } = entry.target
          setState((previous) =>
            previous?.pathname === pathname && previous.id === id ? previous : { pathname, id },
          )
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    )
    for (const item of items) {
      const node = document.getElementById(item.id)
      if (node) observer.observe(node)
    }
    return () => {
      observer.disconnect()
    }
  }, [items, pathname])
  return state?.pathname === pathname ? state.id : null
}

/**
 * The same bar as over the maps: the way back at the left of every page, its tools at the right.
 * Home has nowhere to go back to, so it shows the site's name, clear over the picture until scrolled.
 */
export function SiteHeader({
  name,
  featuredSlug,
  challenges,
  destinations,
}: {
  name: string
  featuredSlug: string
  /** Participation targets by slug; the prompt only appears on a challenge's own pages. */
  challenges: readonly (PromptChallenge & { slug: string; kind?: "circuit" })[]
  /** Listed first in the search. */
  destinations: readonly Destination[]
}) {
  const pathname = usePathname()
  const apex = useApex()
  const current = challenges.find((challenge) => {
    const base = routes.challenge(challenge.slug)
    return pathname === base || pathname.startsWith(`${base}/`)
  })
  const nav = useMemo(
    () =>
      navFor(
        pathname,
        featuredSlug,
        challenges.filter((challenge) => challenge.kind === "circuit").map(({ slug }) => slug),
      ),
    [pathname, featuredSlug, challenges],
  )
  const { scrollY } = useScroll()
  const [scrolled, setScrolled] = useState(false)
  // The menu is "open for a pathname", so navigating closes it automatically.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const active = useActiveSection(nav.items, pathname)
  const isHome = pathname === routes.home && apex === ""
  const back =
    current !== undefined && pathname !== routes.challenge(current.slug)
      ? { label: current.name, href: routes.challengeSection(current.slug, "leaderboard") }
      : { label: name, href: `${apex}${routes.home}` as Route }

  useMotionValueEvent(scrollY, "change", (latest) => {
    setScrolled(latest > 24)
  })

  const close = () => {
    setOpenOn(null)
  }

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-colors duration-200",
        !isHome || scrolled || open ? "bg-bg" : "bg-transparent",
      )}
    >
      <Container>
        <div
          className={cn(
            "flex h-13 items-center justify-between border-b transition-colors duration-200 sm:gap-4",
            !isHome || scrolled || open ? "border-line-strong" : "border-transparent",
          )}
        >
          {isHome ? (
            <Link
              href={routes.home}
              className="flex items-center gap-2.5"
              aria-label={`${name} home`}
            >
              <Logo />
              <span className="hidden font-mono text-sm sm:inline">{name}</span>
            </Link>
          ) : (
            <SectionLink
              href={back.href}
              className="flex min-w-0 items-center gap-1.5 font-mono text-xs hover:underline hover:underline-offset-4 min-[741px]:gap-2 min-[741px]:text-sm"
            >
              <ArrowLeft className="size-4 shrink-0" />
              <span className="truncate">{back.label}</span>
            </SectionLink>
          )}

          <nav aria-label="Primary" className="hidden xl:block">
            <ul className="flex items-center gap-1">
              {nav.items.map((item) => (
                <li key={item.id}>
                  <SectionLink
                    href={item.href}
                    aria-current={active === item.id ? "location" : undefined}
                    className={cn(
                      "relative inline-flex h-9 items-center rounded-lg px-3.5 text-sm transition-colors duration-200",
                      active === item.id ? "text-fg" : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {active === item.id ? (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-lg bg-surface"
                        transition={{ type: "spring", stiffness: 420, damping: 36 }}
                      />
                    ) : null}
                    <span className="relative">{item.label}</span>
                  </SectionLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex shrink-0 items-center sm:gap-2">
            {/* The page scrolls with inertia, which would otherwise take the wheel from the list. */}
            <div data-lenis-prevent className="contents">
              <Jump destinations={destinations} />
            </div>
            <ThemeToggle />
            {current ? (
              // A circuit page has its filled button beside the title; the others have it here.
              <AgentPromptDialog
                challenge={current}
                variant={current.kind === "circuit" ? "outline" : "primary"}
              />
            ) : null}
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <SectionLink href={nav.cta.href}>
                {nav.cta.label}
                <ArrowUpRight className="transition-transform duration-200 group-hover/button:translate-x-0.5 group-hover/button:-translate-y-0.5" />
              </SectionLink>
            </Button>
            <button
              type="button"
              className="-mr-2 inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-fg xl:hidden"
              aria-expanded={open}
              aria-controls="mobile-nav"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => {
                setOpenOn(open ? null : pathname)
              }}
            >
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {open ? (
            <motion.nav
              id="mobile-nav"
              aria-label="Mobile"
              className="my-2 overflow-hidden rounded-lg border border-line-strong bg-bg-raised xl:hidden"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.45, ease: [0.25, 1, 0.5, 1] }}
            >
              <ul className="flex flex-col p-3">
                {nav.items.map((item, index) => (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 * index + 0.1 }}
                  >
                    <SectionLink
                      href={item.href}
                      onClick={close}
                      className={cn(
                        "flex items-baseline justify-between rounded-lg px-4 py-3 text-2xl tracking-tight hover:bg-surface",
                        active === item.id && "text-fg",
                      )}
                    >
                      {item.label}
                      <span className="font-mono text-xs text-fg-faint">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                    </SectionLink>
                  </motion.li>
                ))}
                <li className="mt-2 px-1">
                  <Button asChild className="w-full">
                    <SectionLink href={nav.cta.href} onClick={close}>
                      {nav.cta.label}
                      <ArrowUpRight />
                    </SectionLink>
                  </Button>
                </li>
              </ul>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </Container>
    </header>
  )
}
