"use client"

import { Button, type ButtonProps } from "@autoresearch/ui/components/button"
import { useCopy } from "@autoresearch/ui/hooks/use-copy"
import { Check, Copy } from "lucide-react"

/** Copies text and says so in place. */
export function CopyButton({
  text,
  children,
  ...props
}: Omit<ButtonProps, "onClick" | "asChild"> & { text: string }) {
  const { copied, copy } = useCopy()
  return (
    <Button {...props} onClick={() => void copy(text)}>
      {copied ? <Check /> : <Copy />}
      <span aria-live="polite">{copied ? "Copied" : children}</span>
    </Button>
  )
}
