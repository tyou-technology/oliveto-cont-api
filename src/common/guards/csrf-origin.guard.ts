import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

export const CSRF_ERROR_MESSAGE = 'Cross-origin request rejected';

/**
 * Defesa contra CSRF em endpoints que dependem de credencial ambiente (cookie):
 * se a requisição traz Origin/Referer (todo navegador envia em POST cross-site),
 * a origem precisa constar no allowlist de CORS. Clientes não-browser (sem
 * Origin/Referer) não são vetor de CSRF e passam. Complementa SameSite.
 */
@Injectable()
export class CsrfOriginGuard implements CanActivate {
  private readonly allowedOrigins: string[];

  constructor(config: ConfigService) {
    const raw = config.get<string>('CORS_ORIGIN') ?? '';
    this.allowedOrigins = raw
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = this.resolveOrigin(request);

    if (!origin) return true;
    if (this.allowedOrigins.includes(origin)) return true;

    throw new ForbiddenException(CSRF_ERROR_MESSAGE);
  }

  private resolveOrigin(request: Request): string | null {
    const origin = request.headers.origin;
    if (origin) return origin;

    const referer = request.headers.referer;
    if (!referer) return null;
    try {
      return new URL(referer).origin;
    } catch {
      return null;
    }
  }
}
