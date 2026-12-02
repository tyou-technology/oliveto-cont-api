import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import {
  PARTNER_LOGO,
  PARTNER_LOGO_KEY_PATTERN,
} from '@modules/partners/constants/partners.constants';
import { PartnerLogoStorage } from '@modules/partners/types/partner-logo-storage.type';

const FILE_NOT_FOUND = 'ENOENT';

/**
 * Stores logos on a local directory (a Docker volume in production) that
 * ServeStaticModule exposes under /api/uploads/partners. Keys are random
 * UUIDs, so a replaced logo gets a new URL and can be cached forever.
 */
@Injectable()
export class LocalPartnerLogoStorage implements PartnerLogoStorage {
  private readonly logger = new Logger(LocalPartnerLogoStorage.name);
  private readonly dir: string;
  private readonly publicBaseUrl: string;

  constructor(config: ConfigService) {
    this.dir = config.get<string>('PARTNER_LOGO_STORAGE_DIR') ?? PARTNER_LOGO.defaultStorageDir;
    const apiUrl = config.get<string>('PUBLIC_API_URL') ?? PARTNER_LOGO.defaultPublicApiUrl;
    this.publicBaseUrl = `${apiUrl.replace(/\/+$/, '')}${PARTNER_LOGO.publicPathSuffix}`;
  }

  async save(content: Buffer): Promise<string> {
    await mkdir(this.dir, { recursive: true });
    const key = `${randomUUID()}.${PARTNER_LOGO.outputExtension}`;
    await writeFile(join(this.dir, key), content);
    return key;
  }

  async remove(key: string): Promise<void> {
    if (!PARTNER_LOGO_KEY_PATTERN.test(key)) {
      this.logger.warn(`Refusing to remove unexpected logo key "${key}"`);
      return;
    }
    try {
      await unlink(join(this.dir, key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== FILE_NOT_FOUND) {
        this.logger.warn(`Failed to remove partner logo ${key}: ${(err as Error).message}`);
      }
    }
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }
}
