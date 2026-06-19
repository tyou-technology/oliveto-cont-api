import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { join } from 'path';

const DEFAULT_DIR = './tmp/cnis';

@Injectable()
export class EphemeralStorageService {
  private readonly logger = new Logger(EphemeralStorageService.name);
  private readonly dir: string;

  constructor(config: ConfigService) {
    this.dir = config.get<string>('EPHEMERAL_STORAGE_DIR') ?? DEFAULT_DIR;
  }

  async save(jobId: string, buffer: Buffer): Promise<string> {
    await mkdir(this.dir, { recursive: true });
    const path = join(this.dir, `${jobId}.pdf`);
    await writeFile(path, buffer);
    return path;
  }

  async read(path: string): Promise<Buffer> {
    return readFile(path);
  }

  async discard(path: string): Promise<void> {
    try {
      await unlink(path);
      this.logger.log(`Discarded ephemeral CNIS file ${path}`);
    } catch (error) {
      this.logger.warn(`Failed to discard ephemeral file ${path}: ${(error as Error).message}`);
    }
  }
}
