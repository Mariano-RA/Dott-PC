"use client";

import Link from "next/link";

/**
 * D9: lista única de pestañas del admin (incluida "Pedidos"), compartida por
 * `/admin` y `/admin/pedidos` para que no se desfasen.
 */
export const ADMIN_TABS = [
  { id: "proveedores", label: "Proveedores y listados" },
  { id: "calculadora", label: "Calculadora" },
  { id: "dolar", label: "Dólar" },
  { id: "categorias", label: "Categorías nuevas" },
  { id: "logs", label: "Logs" },
  { id: "pedidos", label: "Pedidos" },
];

const BASE_CLASS =
  "shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-950 focus-visible:ring-offset-2";
const ACTIVE_CLASS = "border-red-950 text-red-950";
const INACTIVE_CLASS =
  "border-transparent text-muted-foreground hover:border-red-200 hover:text-red-900";

/**
 * D7: barra de pestañas unificada (Admin y Mi cuenta): una fila con scroll
 * horizontal, mismo estilo que hoy el admin. Cada item puede traer `onClick`
 * (se renderiza un `<button>`) o `href` (un `<Link>`).
 *
 * @param {object} props
 * @param {Array<{id: string, label: string, onClick?: () => void, href?: string}>} props.items
 * @param {string} props.activeId
 * @param {string} [props.ariaLabel]
 */
export default function SectionTabs({ items, activeId, ariaLabel = "Pestañas" }) {
  return (
    <div className="border-b border-border">
      <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label={ariaLabel}>
        {items.map((item) => {
          const isActive = item.id === activeId;
          const className = `${BASE_CLASS} ${isActive ? ACTIVE_CLASS : INACTIVE_CLASS}`;

          if (item.href) {
            return (
              <Link
                key={item.id}
                href={item.href}
                className={className}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={className}
              aria-current={isActive ? "page" : undefined}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
