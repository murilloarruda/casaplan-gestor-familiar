import * as React from "react";

import { cn } from "@/lib/utils";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, autoFocus, ...props }, ref) => {
  const isMobile = typeof window !== "undefined" && (window.innerWidth < 768 || 'ontouchstart' in window);
  return (
    <textarea
      autoFocus={autoFocus && !isMobile}
      className={cn(
        "flex min-h-[80px] w-full rounded-md border border-input bg-white/95 dark:bg-slate-950/80 px-3 py-2 text-sm shadow-[inset_0_1px_2px_rgba(15,23,42,0.07)] dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)] ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:border-teal-600 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
