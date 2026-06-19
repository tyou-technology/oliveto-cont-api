import { Injectable } from '@nestjs/common';
import { Selic } from '@prisma/client';
import { PrismaService } from '@modules/prisma/prisma.service';

export type SelicUpsert = { competenciaChave: number; taxaMensal: number };

@Injectable()
export class SelicRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByChave(competenciaChave: number): Promise<Selic | null> {
    return this.prisma.selic.findUnique({ where: { competenciaChave } });
  }

  async findMany(gteChave: number, ltChave: number): Promise<Selic[]> {
    return this.prisma.selic.findMany({
      where: { competenciaChave: { gte: gteChave, lt: ltChave } },
      orderBy: { competenciaChave: 'asc' },
    });
  }

  async upsertMany(rows: SelicUpsert[]): Promise<number> {
    for (const row of rows) {
      await this.prisma.selic.upsert({
        where: { competenciaChave: row.competenciaChave },
        update: { taxaMensal: row.taxaMensal },
        create: { competenciaChave: row.competenciaChave, taxaMensal: row.taxaMensal },
      });
    }
    return rows.length;
  }
}
