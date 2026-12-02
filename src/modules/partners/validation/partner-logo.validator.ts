import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isAcceptedImage } from '@common/uploads/image-validation';
import { PARTNER_LOGO } from '@modules/partners/constants/partners.constants';
import { InvalidPartnerLogoException } from '@modules/partners/exception/invalid-partner-logo.exception';

@Injectable()
export class PartnerLogoValidator {
  constructor(private readonly config: ConfigService) {}

  /** Real PNG/JPEG/WebP within PARTNER_LOGO_MAX_MB; see isAcceptedImage. */
  async validate(file: Express.Multer.File): Promise<void> {
    const maxMb = this.config.get<number>('PARTNER_LOGO_MAX_MB') ?? PARTNER_LOGO.defaultMaxMb;
    const accepted = await isAcceptedImage(file, {
      maxMb,
      minDimensionPx: PARTNER_LOGO.minDimensionPx,
    });
    if (!accepted) throw new InvalidPartnerLogoException();
  }
}
