import { LoadingSkeleton, Skeleton } from "@/components/ui/skeleton";

const pageWidth = "mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8";
const panel = "space-y-3 rounded-xl border border-border/70 bg-card p-4 sm:p-5";

function PageHeadingSkeleton() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="w-full max-w-sm space-y-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-3 w-3/4" />
      </div>
      <Skeleton className="h-9 w-32" />
    </div>
  );
}

export function ProblemCardGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className={panel}>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-5 w-12" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-12" />
          </div>
          <div className="border-t border-border/60 pt-3">
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProblemsPageSkeleton() {
  return (
    <LoadingSkeleton label="Loading problems…" className={pageWidth}>
      <PageHeadingSkeleton />
      <div className={panel}><Skeleton className="h-12 w-full" /></div>
      <div className="grid gap-3.5 md:grid-cols-2">
        <div className={panel}><Skeleton className="h-20 w-full" /></div>
        <div className={panel}><Skeleton className="h-20 w-full" /></div>
      </div>
      <div className={panel}>
        <Skeleton className="h-9 w-full max-w-md" />
        <Skeleton className="h-8 w-4/5" />
      </div>
      <ProblemCardGridSkeleton />
    </LoadingSkeleton>
  );
}

export function ProblemDetailSkeleton() {
  return (
    <LoadingSkeleton label="Loading problem details…" className={pageWidth}>
      <Skeleton className="h-8 w-32" />
      <div className={panel}>
        <PageHeadingSkeleton />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-8 w-64 max-w-full" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className={panel}>
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-9 w-2/5" />
          <Skeleton className="h-36 w-full" />
        </div>
        <div className={panel}>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    </LoadingSkeleton>
  );
}

function SharedProblemRowsSkeleton() {
  return (
    <div className="divide-y divide-border/70">
      <div className="grid grid-cols-3 gap-3 bg-tint px-2 py-3 sm:grid-cols-5 sm:px-3">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className={`h-4 w-3/4 ${index === 1 || index === 2 ? "hidden sm:block" : ""}`} />
        ))}
      </div>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="grid min-h-16 grid-cols-3 gap-3 px-2 py-3 sm:grid-cols-5 sm:px-3">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="hidden h-5 w-2/3 sm:block" />
          <Skeleton className="hidden h-4 w-3/5 sm:block" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-7 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function SharedProblemsSkeleton() {
  return (
    <LoadingSkeleton label="Loading shared problems…">
      <SharedProblemRowsSkeleton />
    </LoadingSkeleton>
  );
}

export function GroupDetailSkeleton() {
  return (
    <LoadingSkeleton label="Loading group details…" className={pageWidth}>
      <Skeleton className="h-4 w-28" />
      <div className={panel}><PageHeadingSkeleton /></div>
      <div className="flex gap-4 border-b border-border/70 pb-3">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-5 w-16" />
      </div>
      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-9 w-28" />
        </div>
        <SharedProblemRowsSkeleton />
      </div>
    </LoadingSkeleton>
  );
}

export function RoadmapSkeleton() {
  return (
    <LoadingSkeleton label="Loading roadmap…" className={pageWidth}>
      <div className="border-b border-border/70 pb-5"><PageHeadingSkeleton /></div>
      <div className="grid gap-3.5 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className={panel}>
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
      <div className={panel}>
        <Skeleton className="h-6 w-48 max-w-full" />
        <div className="space-y-3 border-t border-border/60 pt-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </LoadingSkeleton>
  );
}

export function ProblemFormSkeleton({ label }: { label: string }) {
  return (
    <LoadingSkeleton label={label} className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className={panel}>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-9 w-full" />
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <Skeleton className="h-32 w-full" />
      </div>
    </LoadingSkeleton>
  );
}
