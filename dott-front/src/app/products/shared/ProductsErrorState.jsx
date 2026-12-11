import React from "react";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { Button, Card, CardContent } from "@/components/ui";

// CA-5: estado de error coherente con el diseño de tarjeta/tabla nuevo.
export default function ProductsErrorState({
  message = "No pudimos cargar los productos. Intenta nuevamente.",
  onRetry,
}) {
  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-900">
          <ExclamationTriangleIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="text-lg font-semibold text-foreground">No pudimos cargar los productos</p>
        <p className="max-w-xl text-sm text-muted-foreground">{message}</p>
        <Button variant="red" size="md" onClick={onRetry}>
          Reintentar
        </Button>
      </CardContent>
    </Card>
  );
}
