import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-20 w-full min-w-0 rounded-lg border border-border/70 bg-tint/60 px-3 py-2 text-xs text-foreground transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none placeholder:text-text-muted focus-visible:border-primary/80 focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
