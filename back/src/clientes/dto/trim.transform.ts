import { Transform } from "class-transformer";

/** Recorta espacios en los textos antes de validar, para que "   " no pase como valor. */
export const Trim = () =>
  Transform(({ value }) => (typeof value === "string" ? value.trim() : value));
