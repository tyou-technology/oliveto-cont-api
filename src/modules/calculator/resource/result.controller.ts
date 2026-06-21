import { Controller, Get, Param, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '@common/decorators/public.decorator';
import { enrichEvent } from '@common/utils/enrich-event.util';
import {
  CALCULATOR_ACTIONS,
  CALCULATOR_ERROR_MESSAGES,
  CALCULATOR_ROUTES,
} from '@modules/calculator/constants/calculator.constants';
import { JobRepository } from '@modules/calculator/repository/job.repository';
import { JobNotFoundException } from '@modules/calculator/exception/job-not-found.exception';
import { JobStatus } from '@prisma/client';

@ApiTags('Calculadora')
@Controller(CALCULATOR_ROUTES.BASE)
export class ResultController {
  constructor(private readonly jobRepository: JobRepository) {}

  @ApiOperation({ summary: 'Fetch the calculation result by job id (public)' })
  @ApiOkResponse({ description: 'Calculation status and result when ready' })
  @Public()
  @Get(CALCULATOR_ROUTES.RESULT)
  async result(@Param('jobId') jobId: string, @Req() req?: Request) {
    const job = await this.jobRepository.findById(jobId);
    if (!job) throw new JobNotFoundException();

    enrichEvent(req, {
      calculation: { action: CALCULATOR_ACTIONS.VIEW_RESULT, job_id: jobId, status: job.status },
    });

    const resultado = (job.resultado as Record<string, unknown> | null) ?? {};
    // Nunca expõe job.erro cru (pode conter detalhes internos) — só mensagem genérica.
    const erro =
      job.status === JobStatus.FAILED ? CALCULATOR_ERROR_MESSAGES.ANALYSIS_FAILED : undefined;
    return {
      data: { statusAnalise: job.status, erro, ...resultado },
      _links: {
        self: { href: `/${CALCULATOR_ROUTES.BASE}/resultado/${jobId}`, method: 'GET' },
      },
    };
  }
}
