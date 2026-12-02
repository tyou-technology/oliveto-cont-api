import { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'path';
import { IMAGE_UPLOAD } from '@common/uploads/image-upload.constants';

// Images may be loaded by the front from another origin (api.* subdomain, or
// localhost:3000 → :8080 in dev); helmet's default CORP "same-origin" would
// block them.
const CROSS_ORIGIN_RESOURCE_POLICY = ['Cross-Origin-Resource-Policy', 'cross-origin'] as const;

/**
 * Serves an upload directory as static files. Must be registered after helmet
 * so the security headers still apply. Files are immutable (a new upload gets
 * a new UUID key), so they can be cached for a year. Unknown files fall
 * through to Nest's regular JSON 404.
 */
export function registerUploadStatic(
  app: NestExpressApplication,
  dir: string,
  serveRoot: string,
): void {
  app.useStaticAssets(resolve(dir), {
    prefix: serveRoot,
    index: false,
    dotfiles: 'deny',
    immutable: true,
    maxAge: IMAGE_UPLOAD.cacheMaxAge,
    setHeaders: (res) => res.setHeader(...CROSS_ORIGIN_RESOURCE_POLICY),
  });
}
