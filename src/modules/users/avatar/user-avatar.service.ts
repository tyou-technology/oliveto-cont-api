import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sharp from 'sharp';
import { IMAGE_UPLOAD } from '@common/uploads/image-upload.constants';
import { ImageStorage } from '@common/uploads/image-storage.type';
import { isAcceptedImage } from '@common/uploads/image-validation';
import { USER_AVATAR, USER_AVATAR_STORAGE } from '@modules/users/constants/users.constants';
import { InvalidUserAvatarException } from '@modules/users/exception/invalid-user-avatar.exception';

/**
 * Validates, normalizes and stores user avatars. Every upload becomes a
 * 256×256 WebP, center-cropped, with EXIF orientation applied and all
 * metadata dropped (sharp strips EXIF/ICC unless told otherwise).
 */
@Injectable()
export class UserAvatarService {
  constructor(
    private readonly config: ConfigService,
    @Inject(USER_AVATAR_STORAGE) private readonly storage: ImageStorage,
  ) {}

  /** Returns the storage key of the stored avatar. */
  async store(file: Express.Multer.File): Promise<string> {
    await this.validate(file);
    return this.storage.save(await this.normalize(file.buffer));
  }

  async remove(key: string | null | undefined): Promise<void> {
    if (key) await this.storage.remove(key);
  }

  /** Removes a freshly stored avatar if the DB write fails, so no orphan files remain. */
  async withRollback<T>(key: string | undefined, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (err) {
      await this.remove(key);
      throw err;
    }
  }

  private async validate(file: Express.Multer.File): Promise<void> {
    const maxMb = this.config.get<number>('USER_AVATAR_MAX_MB') ?? USER_AVATAR.defaultMaxMb;
    const accepted = await isAcceptedImage(file, {
      maxMb,
      minDimensionPx: USER_AVATAR.minDimensionPx,
    });
    if (!accepted) throw new InvalidUserAvatarException();
  }

  private async normalize(buffer: Buffer): Promise<Buffer> {
    try {
      return await sharp(buffer, { limitInputPixels: IMAGE_UPLOAD.maxInputPixels })
        .rotate()
        .resize(USER_AVATAR.outputSizePx, USER_AVATAR.outputSizePx, {
          fit: 'cover',
          position: 'centre',
        })
        .webp({ quality: USER_AVATAR.outputQuality })
        .toBuffer();
    } catch {
      throw new InvalidUserAvatarException();
    }
  }
}
