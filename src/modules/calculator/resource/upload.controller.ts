import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { ApiAcceptedResponse, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '@common/decorators/public.decorator';
import { enrichEvent } from '@common/utils/enrich-event.util';
import {
  CALCULATION_QUEUE,
  CALCULATOR_ACTIONS,
  CALCULATOR_ROUTES,
  UPLOAD_FILE_FIELD,
  UPLOAD_LIMITS,
} from '@modules/calculator/constants/calculator.constants';
import { UploadCalcRequest } from '@modules/calculator/dto/upload-calc.dto';
import { InvalidFileException } from '@modules/calculator/exception/invalid-file.exception';
import { EphemeralStorageService } from '@modules/calculator/storage/ephemeral-storage.service';
import { JobRepository } from '@modules/calculator/repository/job.repository';
import { CalculationJobData } from '@modules/calculator/processor/calculation.processor';

const BYTES_PER_MB = 1024 * 1024;

@ApiTags('Calculadora')
@Controller(CALCULATOR_ROUTES.BASE)
export class UploadController {
  constructor(
    @InjectQueue(CALCULATION_QUEUE) private readonly queue: Queue<CalculationJobData>,
    private readonly storage: EphemeralStorageService,
    private readonly jobRepository: JobRepository,
    private readonly config: ConfigService,
  ) {}

  @ApiOperation({ summary: 'Upload a CNIS PDF and enqueue the calculation (public)' })
  @ApiConsumes('multipart/form-data')
  @ApiAcceptedResponse({ description: 'Calculation enqueued' })
  @Throttle({ strict: { ttl: 60000, limit: 10 } })
  @Public()
  @Post(CALCULATOR_ROUTES.UPLOAD)
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(FileInterceptor(UPLOAD_FILE_FIELD))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadCalcRequest,
    @Req() req?: Request,
  ) {
    this.validatePdf(file);

    const job = await this.jobRepository.create(dto.leadId);
    const filePath = await this.storage.save(job.id, file.buffer);
    await this.queue.add(CALCULATION_QUEUE, { jobId: job.id, filePath });

    enrichEvent(req, {
      calculation: { action: CALCULATOR_ACTIONS.UPLOAD, job_id: job.id, lead_id: dto.leadId },
    });

    return {
      data: { jobId: job.id },
      _links: {
        result: { href: `/${CALCULATOR_ROUTES.BASE}/resultado/${job.id}`, method: 'GET' },
      },
    };
  }

  private validatePdf(file: Express.Multer.File): void {
    const maxBytes =
      (this.config.get<number>('CNIS_MAX_FILE_MB') ?? UPLOAD_LIMITS.defaultMaxMb) * BYTES_PER_MB;
    const hasSignature = file?.buffer
      ?.subarray(0, 5)
      .toString('latin1')
      .startsWith(UPLOAD_LIMITS.signature);
    if (
      !file ||
      file.mimetype !== UPLOAD_LIMITS.acceptedMime ||
      !hasSignature ||
      file.size > maxBytes
    ) {
      throw new InvalidFileException();
    }
  }
}
