import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@modules/prisma/prisma.service';
import { DarfEntity } from '@modules/tax-guides/entity/darf.entity';
import { DarfNotFoundException } from '@modules/tax-guides/exception/darf-not-found.exception';

@Injectable()
export class DarfsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.DarfUncheckedCreateInput): Promise<DarfEntity> {
    return this.prisma.darf.create({ data });
  }

  async findActive(companyId: string): Promise<DarfEntity[]> {
    return this.prisma.darf.findMany({
      where: { companyId, archivedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findActiveById(companyId: string, id: string): Promise<DarfEntity> {
    const darf = await this.prisma.darf.findFirst({ where: { id, companyId, archivedAt: null } });
    if (!darf) throw new DarfNotFoundException();
    return darf;
  }

  async archive(companyId: string, id: string): Promise<void> {
    const { count } = await this.prisma.darf.updateMany({
      where: { id, companyId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (count === 0) throw new DarfNotFoundException();
  }
}
