import { Module } from '@nestjs/common';
import { PrismaModule } from '@modules/prisma/prisma.module';
import { ArticlesController } from '@modules/articles/resource/articles.controller';
import { ArticlesService } from '@modules/articles/service/articles.service';
import { ArticlesRepository } from '@modules/articles/repository/articles.repository';
import { ArticleMapper } from '@modules/articles/mapper/article.mapper';
import { LocalUserAvatarStorage } from '@modules/users/avatar/local-user-avatar-storage.service';
import { USER_AVATAR_STORAGE } from '@modules/users/constants/users.constants';

@Module({
  imports: [PrismaModule],
  controllers: [ArticlesController],
  providers: [
    ArticlesService,
    ArticlesRepository,
    ArticleMapper,
    // Builds author.avatarUrl; stateless, so a local instance is enough.
    { provide: USER_AVATAR_STORAGE, useClass: LocalUserAvatarStorage },
  ],
  exports: [ArticlesService],
})
export class ArticlesModule {}
