import { Skeleton } from '@/components/ui/skeleton';

export const ListSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <div className="divide-y divide-border">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1">
          <Skeleton className="w-5 h-5 rounded-full shrink-0" />
          <div className="space-y-2 flex-1 max-w-md">
            <Skeleton className="h-4 w-3/4 rounded-md" />
            <Skeleton className="h-3 w-1/2 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-5 w-20 rounded-md shrink-0" />
      </div>
    ))}
  </div>
);

export const CardsGridSkeleton = ({ count = 4 }: { count?: number }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-2xl border bg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-40 rounded-md" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="h-3 w-full rounded-md" />
        <Skeleton className="h-2.5 w-full rounded-full" />
      </div>
    ))}
  </div>
);
