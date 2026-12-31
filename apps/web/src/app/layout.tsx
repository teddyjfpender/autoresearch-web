import { TooltipProvider } from "@autoresearch/ui/components/tooltip"
import { themeInitScript } from "@autoresearch/ui/hooks/use-theme"
import { cn } from "@autoresearch/ui/lib/cn"
import type { Viewport } from "next"
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google"
import type { ReactNode } from "react"

import { SmoothScroll } from "@/features/site/smooth-scroll"
import "./globals.css"

const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" })
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })
const display = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
})

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0f" },
    { media: "(prefers-color-scheme: light)", color: "#f4f1e8" },
  ],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={cn(sans.variable, mono.variable, display.variable)}
    >
      <head>
        {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- static, first-party theme bootstrap */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="grain min-h-dvh overflow-x-clip">
        <TooltipProvider>
          <SmoothScroll />
          <a
            href="#main"
            className="fixed top-3 left-3 z-[60] -translate-y-20 rounded-full bg-accent px-4 py-2 text-sm text-accent-fg focus:translate-y-0"
          >
            Skip to content
          </a>
          {children}
        </TooltipProvider>
      </body>
    </html>
  )
}
