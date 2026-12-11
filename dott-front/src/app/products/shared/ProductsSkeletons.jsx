import React from "react";

// CA-5: skeleton coherente con la nueva tarjeta (imagen arriba + líneas de texto).
export function ProductsGridSkeleton({ count = 8 }) {
  return (
    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex animate-pulse flex-col overflow-hidden rounded-lg border border-border bg-white"
        >
          <div className="aspect-[16/10] border-b border-border bg-neutral-100" />
          <div className="flex flex-col gap-2 p-4">
            <div className="h-4 w-3/5 rounded bg-neutral-100" />
            <div className="h-3 w-full rounded bg-neutral-100" />
            <div className="h-3 w-2/5 rounded bg-neutral-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

// CA-5: skeleton de tabla con miniatura, coherente con la fila nueva.
export function ProductsTableSkeleton({ rows = 8 }) {
  return (
    <div className="w-full animate-pulse space-y-3">
      <div className="hidden h-10 w-full rounded-md bg-neutral-100 sm:block" />
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-md border border-border p-3">
          <div className="h-12 w-12 shrink-0 rounded-md bg-neutral-100" />
          <div className="h-4 flex-1 rounded bg-neutral-100" />
        </div>
      ))}
    </div>
  );
}
