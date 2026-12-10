import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";

/**
 * Lee el dueño de la request: el `sub` que `AuthorizationGuard` deja en `req.auth.payload` (D1).
 * Sin `sub` no hay a quién atribuir los datos: 401 en vez de seguir con un dueño vacío.
 */
export function extraerClienteSub(request: any): string {
  const sub = request?.auth?.payload?.sub;
  if (typeof sub !== "string" || sub.length === 0) {
    throw new UnauthorizedException("El token no identifica al usuario");
  }
  return sub;
}

export const ClienteSub = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    extraerClienteSub(context.switchToHttp().getRequest())
);
