import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { IMAGE_KEY_PATTERN, IMAGE_UPLOAD } from '@common/uploads/image-upload.constants';
import { ImageStorage } from '@common/uploads/image-storage.type';

const FILE_NOT_FOUND = 'ENOENT';

export interface LocalImageStorageOptions {
  /** Directory the files are written to (a Docker volume in production). */
  dir: string;
  /** Absolute URL prefix the directory is served under. */
  publicBaseUrl: string;
  /** Name used in log lines. */
  label: string;
}

/** `${PUBLIC_API_URL}${suffix}`, without a doubled slash. */
export function buildPublicBaseUrl(config: ConfigService, suffix: string): string {
  const apiUrl = config.get<string>('PUBLIC_API_URL') ?? IMAGE_UPLOAD.defaultPublicApiUrl;
  return `${apiUrl.replace(/\/+$/, '')}${suffix}`;
}

/**
 * Stores images on a local directory served as static files. Keys are random
 * UUIDs, so a replaced image gets a new URL and can be cached forever.
 */
export class LocalImageStorage implements ImageStorage {
  private readonly logger: Logger;

  constructor(private readonly options: LocalImageStorageOptions) {
    this.logger = new Logger(options.label);
  }

  async save(content: Buffer): Promise<string> {
    await mkdir(this.options.dir, { recursive: true });
    const key = `${randomUUID()}.${IMAGE_UPLOAD.outputExtension}`;
    await writeFile(join(this.options.dir, key), content);
    return key;
  }

  async remove(key: string): Promise<void> {
    if (!IMAGE_KEY_PATTERN.test(key)) {
      this.logger.warn(`Refusing to remove unexpected image key "${key}"`);
      return;
    }
    try {
      await unlink(join(this.options.dir, key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== FILE_NOT_FOUND) {
        this.logger.warn(`Failed to remove image ${key}: ${(err as Error).message}`);
      }
    }
  }

  publicUrl(key: string): string {
    return `${this.options.publicBaseUrl}/${key}`;
  }
}
