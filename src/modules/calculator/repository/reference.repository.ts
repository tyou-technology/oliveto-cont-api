import { Injectable } from '@nestjs/common';
import { Aliquota, FaixaAgentePublico, Modalidade, Teto } from '@prisma/client';
import { PrismaService } from '@modules/prisma/prisma.service';

@Injectable()
export class ReferenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findTetoVigente(competenciaChave: number): Promise<Teto | null> {
    return this.prisma.teto.findFirst({
      where: { competenciaChave: { lte: competenciaChave } },
      orderBy: { competenciaChave: 'desc' },
    });
  }

  async findFaixa(base: number, ano: number): Promise<FaixaAgentePublico | null> {
    return this.prisma.faixaAgentePublico.findFirst({
      where: { ano, salarioDe: { lte: base }, salarioAte: { gte: base } },
    });
  }

  async findAliquota(modalidade: Modalidade, ano: number): Promise<Aliquota | null> {
    return this.prisma.aliquota.findUnique({
      where: { ano_modalidade: { ano, modalidade } },
    });
  }
}
