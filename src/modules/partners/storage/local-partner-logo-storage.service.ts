import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildPublicBaseUrl, LocalImageStorage } from '@common/uploads/local-image-storage';
import { PARTNER_LOGO } from '@modules/partners/constants/partners.constants';
import { PartnerLogoStorage } from '@modules/partners/types/partner-logo-storage.type';

/** Partner logos on the local upload volume, served under /api/uploads/partners. */
@Injectable()
export class LocalPartnerLogoStorage extends LocalImageStorage implements PartnerLogoStorage {
  constructor(config: ConfigService) {
    super({
      dir: config.get<string>('PARTNER_LOGO_STORAGE_DIR') ?? PARTNER_LOGO.defaultStorageDir,
      publicBaseUrl: buildPublicBaseUrl(config, PARTNER_LOGO.publicPathSuffix),
      label: LocalPartnerLogoStorage.name,
    });
  }
}
