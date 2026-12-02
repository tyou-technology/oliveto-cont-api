import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'path';
import { PARTNER_LOGO } from '@modules/partners/constants/partners.constants';

// Logos may be loaded by the front from another origin (api.* subdomain, or
// localhost:3000 → :8080 in dev); helmet's default CORP "same-origin" would
// block them.
const CROSS_ORIGIN_RESOURCE_POLICY = ['Cross-Origin-Resource-Policy', 'cross-origin'] as const;

/**
 * Serves uploaded partner logos as static files. Must be registered after
 * helmet so the security headers still apply. Files are immutable (a new
 * upload gets a new UUID key), so they can be cached for a year. Unknown
 * files fall through to Nest's regular JSON 404.
 */
export function registerPartnerLogoStatic(
  app: NestExpressApplication,
  config: ConfigService,
): void {
  const dir = config.get<string>('PARTNER_LOGO_STORAGE_DIR') ?? PARTNER_LOGO.defaultStorageDir;
  app.useStaticAssets(resolve(dir), {
    prefix: PARTNER_LOGO.serveRoot,
    index: false,
    dotfiles: 'deny',
    immutable: true,
    maxAge: PARTNER_LOGO.cacheMaxAge,
    setHeaders: (res) => res.setHeader(...CROSS_ORIGIN_RESOURCE_POLICY),
  });
}
