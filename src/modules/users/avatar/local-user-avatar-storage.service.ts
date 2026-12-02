import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildPublicBaseUrl, LocalImageStorage } from '@common/uploads/local-image-storage';
import { USER_AVATAR } from '@modules/users/constants/users.constants';

/** User avatars on the local upload volume, served under /api/uploads/avatars. */
@Injectable()
export class LocalUserAvatarStorage extends LocalImageStorage {
  constructor(config: ConfigService) {
    super({
      dir: config.get<string>('USER_AVATAR_STORAGE_DIR') ?? USER_AVATAR.defaultStorageDir,
      publicBaseUrl: buildPublicBaseUrl(config, USER_AVATAR.publicPathSuffix),
      label: LocalUserAvatarStorage.name,
    });
  }
}
