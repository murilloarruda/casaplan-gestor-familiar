import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, autoFocus, ...props }, ref) => {
    const isMobile = typeof window !== "undefined" && (window.innerWidth < 768 || 'ontouchstart' in window);
    return (
      <input
        type={type}
        autoFocus={autoFocus && !isMobile}
        className={cn(
          "flex h-10 w-full min-w-0 rounded-md border border-input bg-white/95 dark:bg-slate-950/80 px-3 py-2 text-base shadow-[inset_0_1px_2px_rgba(15,23,42,0.07)] dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)] ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:border-teal-600 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
