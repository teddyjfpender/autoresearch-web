import { TooltipProvider } from "@autoresearch/ui/components/tooltip"
import { themeInitScript } from "@autoresearch/ui/hooks/use-theme"
import { cn } from "@autoresearch/ui/lib/cn"
import type { Viewport } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import type { ReactNode } from "react"

import { SmoothScroll } from "@/features/site/smooth-scroll"
import "./globals.css"

const sans = Inter({ subsets: ["latin"], variable: "--font-inter" })
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" })
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#080c13" },
    { media: "(prefers-color-scheme: light)", color: "#f5f8ff" },
  ],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={cn(sans.variable, mono.variable)}
    >
      <head>
        {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- static, first-party theme bootstrap */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh overflow-x-clip">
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
