import { TooltipProvider } from "@autoresearch/ui/components/tooltip"
import { cn } from "@autoresearch/ui/lib/cn"
import { themeInitScript } from "@autoresearch/ui/lib/theme"
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google"
import type { ReactNode } from "react"

import "./globals.css"

const sans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" })
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" })
const display = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
})

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={cn(sans.variable, mono.variable, display.variable)}
    >
      <head>
        {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- static, first-party theme bootstrap */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="grain min-h-dvh overflow-x-clip">
        <TooltipProvider>
          <a
            href="#main"
            className="fixed top-3 left-3 z-[60] -translate-y-20 rounded-lg bg-accent px-4 py-2 text-sm text-accent-fg focus:translate-y-0"
          >
            Skip to content
          </a>
          {children}
        </TooltipProvider>
      </body>
    </html>
  )
}
