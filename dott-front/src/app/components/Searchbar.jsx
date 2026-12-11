"use client";

import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";

const Searchbar = () => {
  const router = useRouter();
  const pathname = usePathname();

  // CA-12: al entrar a /products/keywords/... el campo muestra lo que se buscó.
  const keywordFromPath = useMemo(() => {
    const match = pathname?.match(/^\/products\/keywords\/(.+)$/);
    if (!match) return "";

    // CA-8: si la URL tiene un `%` mal formado, decodeURIComponent lanza; usamos el texto crudo.
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }, [pathname]);

  const [searchValue, setSearchValue] = useState(keywordFromPath);

  // Si cambia la ruta (por ejemplo al buscar), el campo refleja lo buscado.
  useEffect(() => {
    setSearchValue(keywordFromPath);
  }, [keywordFromPath]);

  function handleSearchValue(e) {
    setSearchValue(e.target.value);
  }

  // CA-12: el botón de limpiar solo vacía el campo, sin disparar una búsqueda.
  function clearSearch() {
    setSearchValue("");
  }

  function searchProduct(e) {
    e.preventDefault();
    const query = searchValue.trim().replace(/\s+/g, " ");

    if (query) {
      router.push(`/products/keywords/${encodeURIComponent(query)}`);
    } else {
      router.push("/products/list");
    }
  }

  return (
    <form onSubmit={searchProduct} role="search" className="w-full max-w-md">
      <div className="flex h-11 items-center gap-2 rounded-md border border-red-200 bg-white pl-3 pr-1.5 shadow-sm focus-within:ring-2 focus-within:ring-red-700">
        <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
        <input
          className="w-full min-w-0 bg-transparent py-2 text-sm text-red-950 placeholder:text-red-400 focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          type="text"
          value={searchValue}
          onChange={handleSearchValue}
          placeholder="Buscar productos..."
          aria-label="Buscar productos"
        />
        {searchValue ? (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Limpiar búsqueda"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700"
          >
            <XMarkIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="submit"
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-red-950 px-3 text-sm font-semibold text-white transition hover:bg-red-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-1"
        >
          Buscar
        </button>
      </div>
    </form>
  );
};

export default Searchbar;
