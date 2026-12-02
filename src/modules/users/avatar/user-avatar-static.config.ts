import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { registerUploadStatic } from '@common/uploads/upload-static.config';
import { USER_AVATAR } from '@modules/users/constants/users.constants';

/** Serves uploaded user avatars; see registerUploadStatic. */
export function registerUserAvatarStatic(app: NestExpressApplication, config: ConfigService): void {
  const dir = config.get<string>('USER_AVATAR_STORAGE_DIR') ?? USER_AVATAR.defaultStorageDir;
  registerUploadStatic(app, dir, USER_AVATAR.serveRoot);
}
