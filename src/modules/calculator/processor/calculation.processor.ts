import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { CALCULATION_QUEUE } from '@modules/calculator/constants/calculator.constants';
import { CalculatorOrchestratorService } from '@modules/calculator/service/calculator-orchestrator.service';

export type CalculationJobData = { jobId: string; filePath: string };

@Processor(CALCULATION_QUEUE)
export class CalculationProcessor extends WorkerHost {
  constructor(private readonly orchestrator: CalculatorOrchestratorService) {
    super();
  }

  async process(job: Job<CalculationJobData>): Promise<void> {
    await this.orchestrator.processar(job.data.jobId, job.data.filePath);
  }
}
