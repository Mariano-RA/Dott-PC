import React from "react";
import { ListBulletIcon, Squares2X2Icon, XMarkIcon } from "@heroicons/react/20/solid";
import Dropdown from "@/app/components/Dropdown";
import ProveedorDropdown from "@/app/components/ProveedorDropdown";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/utils";

function viewButtonClass(isActive) {
  return cn(
    "inline-flex min-h-[40px] items-center justify-center gap-1.5 px-3 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600",
    isActive ? "bg-red-100 text-red-900" : "text-neutral-600 hover:bg-red-50"
  );
}

export default function ProductsToolbar({
  badgeLabel,
  title,
  showTypeGrid,
  onChangeView,
  sortType,
  onSortChange,
  proveedor,
  onProveedorChange,
  activeFilters = [],
  totalResults,
}) {
  return (
    <div className="space-y-4">
      <div className="flex w-full flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Badge variant="neutral">{badgeLabel}</Badge>
          <p className="truncate text-lg font-semibold text-foreground">{title}</p>
        </div>

        {/* CA-4: un único juego de controles de vista (sin duplicar), orden, proveedor y contador. */}
        <div className="flex flex-wrap items-center gap-2">
          {typeof totalResults === "number" ? (
            <span className="text-sm font-medium text-neutral-600">
              {totalResults} {totalResults === 1 ? "resultado" : "resultados"}
            </span>
          ) : null}
          <div
            className="inline-flex overflow-hidden rounded-md border border-red-200 bg-white"
            role="group"
            aria-label="Vista"
          >
            <button
              type="button"
              onClick={() => onChangeView("grid")}
              className={viewButtonClass(showTypeGrid)}
              aria-pressed={showTypeGrid}
              aria-label="Vista grilla"
            >
              <Squares2X2Icon className="h-4 w-4" aria-hidden="true" />
              Grilla
            </button>
            <button
              type="button"
              onClick={() => onChangeView("list")}
              className={cn(viewButtonClass(!showTypeGrid), "border-l border-red-200")}
              aria-pressed={!showTypeGrid}
              aria-label="Vista lista"
            >
              <ListBulletIcon className="h-4 w-4" aria-hidden="true" />
              Lista
            </button>
          </div>
          <Dropdown selectedKey={sortType} onChange={onSortChange} />
          <ProveedorDropdown selectedKey={proveedor} onChange={onProveedorChange} />
        </div>
      </div>

      {activeFilters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {activeFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={filter.onRemove}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-semibold text-red-900 transition hover:bg-red-100"
            >
              {filter.label}
              <XMarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
