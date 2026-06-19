import { Injectable } from '@nestjs/common';
import { Selic } from '@prisma/client';
import { PrismaService } from '@modules/prisma/prisma.service';
import { SelicUpsert } from '@modules/calculator/types/selic-upsert.type';

@Injectable()
export class SelicRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<Selic[]> {
    return this.prisma.selic.findMany({ orderBy: { competenciaChave: 'asc' } });
  }

  async upsertMany(rows: SelicUpsert[]): Promise<number> {
    await this.prisma.$transaction(
      rows.map((row) =>
        this.prisma.selic.upsert({
          where: { competenciaChave: row.competenciaChave },
          update: { taxaMensal: row.taxaMensal },
          create: { competenciaChave: row.competenciaChave, taxaMensal: row.taxaMensal },
        }),
      ),
    );
    return rows.length;
  }
}
