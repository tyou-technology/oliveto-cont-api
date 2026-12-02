import { Injectable } from '@nestjs/common';
import * as sharp from 'sharp';
import { PARTNER_LOGO } from '@modules/partners/constants/partners.constants';
import { InvalidPartnerLogoException } from '@modules/partners/exception/invalid-partner-logo.exception';

/**
 * Normalizes every uploaded logo to a small WebP: honours EXIF orientation,
 * fits inside the output box without upscaling and drops all metadata
 * (sharp strips EXIF/ICC unless told otherwise). Keeps the home grid light
 * and uniform regardless of what the admin uploads.
 */
@Injectable()
export class PartnerLogoProcessor {
  async normalize(buffer: Buffer): Promise<Buffer> {
    try {
      return await sharp(buffer, { limitInputPixels: PARTNER_LOGO.maxInputPixels })
        .rotate()
        .resize({
          width: PARTNER_LOGO.outputMaxWidth,
          height: PARTNER_LOGO.outputMaxHeight,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: PARTNER_LOGO.outputQuality })
        .toBuffer();
    } catch {
      throw new InvalidPartnerLogoException();
    }
  }
}
