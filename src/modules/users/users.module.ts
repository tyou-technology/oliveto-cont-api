import { Module } from '@nestjs/common';
import { LocalUserAvatarStorage } from './avatar/local-user-avatar-storage.service';
import { UserAvatarService } from './avatar/user-avatar.service';
import { USER_AVATAR_STORAGE } from './constants/users.constants';
import { UserMapper } from './mapper/user.mapper';
import { UsersRepository } from './repository/users.repository';
import { UsersController } from './resource/users.controller';
import { UsersService } from './service/users.service';

@Module({
  controllers: [UsersController],
  providers: [
    UsersService,
    UsersRepository,
    UserMapper,
    UserAvatarService,
    { provide: USER_AVATAR_STORAGE, useClass: LocalUserAvatarStorage },
  ],
  exports: [UsersService],
})
export class UsersModule {}
