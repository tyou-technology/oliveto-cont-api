import { Injectable, Logger } from '@nestjs/common';
import { ParserCnisService } from '@modules/calculator/service/parser-cnis.service';
import { CalculoService } from '@modules/calculator/service/calculo.service';
import { EphemeralStorageService } from '@modules/calculator/storage/ephemeral-storage.service';
import { JobRepository } from '@modules/calculator/repository/job.repository';

@Injectable()
export class CalculatorOrchestratorService {
  private readonly logger = new Logger(CalculatorOrchestratorService.name);

  constructor(
    private readonly parser: ParserCnisService,
    private readonly calculo: CalculoService,
    private readonly storage: EphemeralStorageService,
    private readonly jobRepository: JobRepository,
  ) {}

  async processar(jobId: string, filePath: string): Promise<void> {
    await this.jobRepository.markProcessing(jobId);
    try {
      const buffer = await this.storage.read(filePath);
      const registros = await this.parser.extrair(buffer);
      const resultado = await this.calculo.calcular(registros, new Date());
      await this.jobRepository.markConcluida(jobId, resultado);
    } catch (error) {
      this.logger.error(`Calculation job ${jobId} failed`, error as Error);
      await this.jobRepository.markFailed(jobId, (error as Error).message);
    } finally {
      await this.storage.discard(filePath);
    }
  }
}
