import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { registerUploadStatic } from '@common/uploads/upload-static.config';
import { PARTNER_LOGO } from '@modules/partners/constants/partners.constants';

/** Serves uploaded partner logos; see registerUploadStatic. */
export function registerPartnerLogoStatic(
  app: NestExpressApplication,
  config: ConfigService,
): void {
  const dir = config.get<string>('PARTNER_LOGO_STORAGE_DIR') ?? PARTNER_LOGO.defaultStorageDir;
  registerUploadStatic(app, dir, PARTNER_LOGO.serveRoot);
}
