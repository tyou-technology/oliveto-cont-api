import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '@modules/prisma/prisma.module';
import { LeadsModule } from '@modules/leads/leads.module';
import { CALCULATION_QUEUE } from '@modules/calculator/constants/calculator.constants';
import { ReferenceRepository } from '@modules/calculator/repository/reference.repository';
import { ReferenceService } from '@modules/calculator/service/reference.service';
import { SelicRepository } from '@modules/calculator/repository/selic.repository';
import { SelicService } from '@modules/calculator/service/selic.service';
import { BcbSelicClient } from '@modules/calculator/resource/client/bcb-selic.client';
import { ParserCnisService } from '@modules/calculator/service/parser-cnis.service';
import { CalculoService } from '@modules/calculator/service/calculo.service';
import { JobRepository } from '@modules/calculator/repository/job.repository';
import { CnisFileValidator } from '@modules/calculator/validation/cnis-file.validator';
import { EphemeralStorageService } from '@modules/calculator/storage/ephemeral-storage.service';
import { CalculatorOrchestratorService } from '@modules/calculator/service/calculator-orchestrator.service';
import { CalculationProcessor } from '@modules/calculator/processor/calculation.processor';
import { UploadController } from '@modules/calculator/resource/upload.controller';
import { ResultController } from '@modules/calculator/resource/result.controller';
import { CalcLeadController } from '@modules/calculator/resource/calc-lead.controller';

@Module({
  imports: [PrismaModule, LeadsModule, BullModule.registerQueue({ name: CALCULATION_QUEUE })],
  controllers: [UploadController, ResultController, CalcLeadController],
  providers: [
    ReferenceRepository,
    ReferenceService,
    SelicRepository,
    SelicService,
    BcbSelicClient,
    ParserCnisService,
    CalculoService,
    JobRepository,
    CnisFileValidator,
    EphemeralStorageService,
    CalculatorOrchestratorService,
    CalculationProcessor,
  ],
})
export class CalculatorModule {}
