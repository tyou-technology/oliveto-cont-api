import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sharp from 'sharp';
import { BYTES_PER_MB, PARTNER_LOGO } from '@modules/partners/constants/partners.constants';
import { InvalidPartnerLogoException } from '@modules/partners/exception/invalid-partner-logo.exception';

@Injectable()
export class PartnerLogoValidator {
  constructor(private readonly config: ConfigService) {}

  /**
   * Validates by content, never by the client-sent MIME type or extension:
   * sharp decodes the header and reports the real format, so an SVG renamed
   * to ".png" is still rejected.
   */
  async validate(file: Express.Multer.File): Promise<void> {
    if (!file?.buffer?.length || this.exceedsSize(file)) {
      throw new InvalidPartnerLogoException();
    }

    const metadata = await this.readMetadata(file.buffer);
    const hasAcceptedFormat = PARTNER_LOGO.acceptedFormats.includes(metadata.format ?? '');
    const hasMinimumSize =
      (metadata.width ?? 0) >= PARTNER_LOGO.minDimensionPx &&
      (metadata.height ?? 0) >= PARTNER_LOGO.minDimensionPx;

    if (!hasAcceptedFormat || !hasMinimumSize) {
      throw new InvalidPartnerLogoException();
    }
  }

  private exceedsSize(file: Express.Multer.File): boolean {
    const maxMb = this.config.get<number>('PARTNER_LOGO_MAX_MB') ?? PARTNER_LOGO.defaultMaxMb;
    return file.size > maxMb * BYTES_PER_MB;
  }

  private async readMetadata(buffer: Buffer): Promise<sharp.Metadata> {
    try {
      return await sharp(buffer, { limitInputPixels: PARTNER_LOGO.maxInputPixels }).metadata();
    } catch {
      throw new InvalidPartnerLogoException();
    }
  }
}
