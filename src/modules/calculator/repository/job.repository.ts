import { Injectable } from '@nestjs/common';
import { CalculationJob, JobStatus } from '@prisma/client';
import { PrismaService } from '@modules/prisma/prisma.service';
import { CalculoResultado } from '@modules/calculator/types/calculo-resultado.type';
import { resultadoToJson } from '@modules/calculator/mapper/calc-lead.mapper';

@Injectable()
export class JobRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(leadId?: string): Promise<CalculationJob> {
    return this.prisma.calculationJob.create({ data: { leadId } });
  }

  async findById(id: string): Promise<CalculationJob | null> {
    return this.prisma.calculationJob.findUnique({ where: { id } });
  }

  async findLatestConcludedByLead(leadId: string): Promise<CalculationJob | null> {
    return this.prisma.calculationJob.findFirst({
      where: { leadId, status: JobStatus.CONCLUIDA },
      orderBy: { completedAt: 'desc' },
    });
  }

  async markProcessing(id: string): Promise<CalculationJob> {
    return this.prisma.calculationJob.update({
      where: { id },
      data: { status: JobStatus.PROCESSING },
    });
  }

  async markConcluida(id: string, resultado: CalculoResultado): Promise<CalculationJob> {
    return this.prisma.calculationJob.update({
      where: { id },
      data: {
        status: JobStatus.CONCLUIDA,
        resultado: resultadoToJson(resultado),
        completedAt: new Date(),
      },
    });
  }

  async markFailed(id: string, erro: string): Promise<CalculationJob> {
    return this.prisma.calculationJob.update({
      where: { id },
      data: { status: JobStatus.FAILED, erro, completedAt: new Date() },
    });
  }
}
