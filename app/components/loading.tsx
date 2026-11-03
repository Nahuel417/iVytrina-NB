import { Card, CardContent, CardHeader } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";

export function ListSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: count }, (_, index) => (
        <Card key={index}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-4 w-56" />
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Skeleton className="h-4 w-full max-w-sm" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      ))}
      <span className="sr-only">Cargando contenido…</span>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Cargando solicitud">
      <CardContent className="flex flex-col gap-5 p-6">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-72" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
        <Skeleton className="h-40 w-full" />
        <span className="sr-only">Cargando solicitud…</span>
      </CardContent>
    </Card>
  );
}
