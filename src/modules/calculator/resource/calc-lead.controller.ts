import { Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '@common/decorators/public.decorator';
import { enrichEvent } from '@common/utils/enrich-event.util';
import { LeadsService } from '@modules/leads/service/leads.service';
import {
  CALCULATOR_ACTIONS,
  CALCULATOR_ROUTES,
} from '@modules/calculator/constants/calculator.constants';
import { CreateCalcLeadRequest } from '@modules/calculator/dto/create-calc-lead.dto';
import { ContactLeadRequest } from '@modules/calculator/dto/contact-lead.dto';
import { JobRepository } from '@modules/calculator/repository/job.repository';
import { resultadoToLeadInput } from '@modules/calculator/mapper/calc-lead.mapper';
import { CalculoResultado } from '@modules/calculator/types/calculo-resultado.type';

@ApiTags('Calculadora')
@Controller(CALCULATOR_ROUTES.BASE)
export class CalcLeadController {
  constructor(
    private readonly leadsService: LeadsService,
    private readonly jobRepository: JobRepository,
  ) {}

  @ApiOperation({ summary: 'Create a calculator lead with LGPD consent (public)' })
  @ApiCreatedResponse({ description: 'Lead created' })
  @Throttle({ strict: { ttl: 60000, limit: 10 } })
  @Public()
  @Post(CALCULATOR_ROUTES.LEAD)
  @HttpCode(HttpStatus.CREATED)
  async createLead(@Body() dto: CreateCalcLeadRequest, @Req() req?: Request) {
    const lead = await this.leadsService.createFromCalculator(dto);

    enrichEvent(req, {
      lead: { action: CALCULATOR_ACTIONS.CREATE_LEAD, lead_id: lead.id, source: lead.origin },
    });

    return {
      data: { leadId: lead.id },
      _links: {
        self: { href: `/${CALCULATOR_ROUTES.BASE}/lead/${lead.id}`, method: 'GET' },
        upload: { href: `/${CALCULATOR_ROUTES.BASE}/upload`, method: 'POST' },
      },
    };
  }

  @ApiOperation({ summary: 'Trigger contact CTA, enriching the lead with calculation results' })
  @ApiOkResponse({ description: 'Lead enriched' })
  @Throttle({ strict: { ttl: 60000, limit: 10 } })
  @Public()
  @Post(CALCULATOR_ROUTES.CONTACT)
  @HttpCode(HttpStatus.OK)
  async contato(
    @Param('id') id: string,
    @Body() dto: ContactLeadRequest,
    @Req() req?: Request,
  ) {
    const job = await this.jobRepository.findLatestConcludedByLead(id);
    const aggregates = job?.resultado
      ? resultadoToLeadInput(job.resultado as unknown as CalculoResultado)
      : {};

    const lead = await this.leadsService.enrichWithCalculation(id, {
      ...aggregates,
      email: dto.email,
    });

    enrichEvent(req, {
      lead: { action: CALCULATOR_ACTIONS.CONTACT, lead_id: id, has_email: !!dto.email },
    });

    return {
      data: lead,
      _links: { self: { href: `/${CALCULATOR_ROUTES.BASE}/lead/${id}`, method: 'GET' } },
    };
  }
}
