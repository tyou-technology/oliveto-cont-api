import { Injectable } from '@nestjs/common';
import { Aliquota, FaixaAgentePublico, Teto } from '@prisma/client';
import { PrismaService } from '@modules/prisma/prisma.service';

@Injectable()
export class ReferenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAllTetos(): Promise<Teto[]> {
    return this.prisma.teto.findMany({ orderBy: { competenciaChave: 'desc' } });
  }

  async findAllFaixas(): Promise<FaixaAgentePublico[]> {
    return this.prisma.faixaAgentePublico.findMany();
  }

  async findAllAliquotas(): Promise<Aliquota[]> {
    return this.prisma.aliquota.findMany();
  }
}
