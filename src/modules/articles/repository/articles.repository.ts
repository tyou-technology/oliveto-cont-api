import { Inject, Injectable } from '@nestjs/common';
import { ArticleStatus } from '@common/types/enums';
import { PRISMA_ERROR_CODES } from '@common/constants/prisma-error-codes';
import { ImageStorage } from '@common/uploads/image-storage.type';
import { PrismaService } from '@modules/prisma/prisma.service';
import { withAvatarUrl, AvatarColumns } from '@modules/users/avatar/avatar-url';
import { USER_AVATAR_STORAGE } from '@modules/users/constants/users.constants';
import { ArticleNotFoundException } from '@modules/articles/exception/article-not-found.exception';
import { ArticleEntity } from '@modules/articles/entity/article.entity';
import { CreateArticleData, UpdateArticleData } from '@modules/articles/types/article-data.type';

export type { CreateArticleData, UpdateArticleData };

const ARTICLE_INCLUDE = {
  author: { select: { id: true, name: true, avatarUrl: true, avatarKey: true } },
  articleTags: {
    include: {
      tag: { select: { id: true, name: true, color: true, icon: true } },
    },
  },
};

@Injectable()
export class ArticlesRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(USER_AVATAR_STORAGE) private readonly avatarStorage: ImageStorage,
  ) {}

  async findBySlug(slug: string): Promise<ArticleEntity | null> {
    const article = await this.prisma.article.findUnique({
      where: { slug },
      include: ARTICLE_INCLUDE,
    });
    return article ? this.toEntity(article) : null;
  }

  async findById(id: string): Promise<ArticleEntity> {
    const article = await this.prisma.article.findUnique({
      where: { id },
      include: ARTICLE_INCLUDE,
    });
    if (!article) throw new ArticleNotFoundException();
    return this.toEntity(article);
  }

  async create(data: CreateArticleData): Promise<ArticleEntity> {
    return this.toEntity(await this.prisma.article.create({ data, include: ARTICLE_INCLUDE }));
  }

  async update(id: string, data: UpdateArticleData): Promise<ArticleEntity> {
    try {
      return this.toEntity(
        await this.prisma.article.update({
          where: { id },
          data,
          include: ARTICLE_INCLUDE,
        }),
      );
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new ArticleNotFoundException();
      throw err;
    }
  }

  async publish(id: string): Promise<ArticleEntity> {
    try {
      return this.toEntity(
        await this.prisma.article.update({
          where: { id },
          data: { status: ArticleStatus.PUBLISHED, publishedAt: new Date() },
          include: ARTICLE_INCLUDE,
        }),
      );
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new ArticleNotFoundException();
      throw err;
    }
  }

  async archive(id: string): Promise<ArticleEntity> {
    try {
      return this.toEntity(
        await this.prisma.article.update({
          where: { id },
          data: { status: ArticleStatus.ARCHIVED },
          include: ARTICLE_INCLUDE,
        }),
      );
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new ArticleNotFoundException();
      throw err;
    }
  }

  async incrementVisitsCount(id: string): Promise<void> {
    try {
      await this.prisma.article.update({
        where: { id },
        data: { visitsCount: { increment: 1 } },
        select: { id: true },
      });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new ArticleNotFoundException();
      throw err;
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.article.delete({ where: { id } });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new ArticleNotFoundException();
      throw err;
    }
  }

  async findMany(
    where: Record<string, unknown>,
    skip: number,
    take: number,
  ): Promise<{ articles: ArticleEntity[]; total: number }> {
    const [articles, total] = await Promise.all([
      this.prisma.article.findMany({
        where,
        skip,
        take,
        orderBy: { publishedAt: 'desc' },
        include: ARTICLE_INCLUDE,
      }),
      this.prisma.article.count({ where }),
    ]);
    return { articles: articles.map((article) => this.toEntity(article)), total };
  }

  /** Public author photo URL, built from the uploaded avatar key. */
  private toEntity(row: { author: AvatarColumns & object }): ArticleEntity {
    return {
      ...row,
      author: withAvatarUrl(this.avatarStorage, row.author),
    } as unknown as ArticleEntity;
  }
}
