import { Body, Controller, Header, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { enrichEvent } from '@common/utils/enrich-event.util';
import { TAX_GUIDES_ROUTE } from '@modules/tax-guides/constants/tax-guides.constants';
import { GenerateGuidesRequest } from '@modules/tax-guides/dto/generate-guides.request';
import { GuideResultResponse } from '@modules/tax-guides/dto/guide-result.response';
import { TaxGuidesService } from '@modules/tax-guides/service/tax-guides.service';

@ApiTags('tax-guides')
@ApiBearerAuth()
@Controller(TAX_GUIDES_ROUTE)
export class TaxGuidesController {
  constructor(private readonly taxGuidesService: TaxGuidesService) {}

  @ApiOperation({
    summary: 'Generate or recalculate the tax guides of a CNPJ',
    description: 'One result per document. May take over 30 seconds. See docs/specs/tax-guides.md',
  })
  @ApiOkResponse({ type: [GuideResultResponse] })
  @ApiBadRequestResponse({ description: 'Invalid field, or DARF without its data' })
  @ApiServiceUnavailableResponse({ description: 'Serpro is not configured' })
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post()
  async generate(@Body() dto: GenerateGuidesRequest, @Req() req?: Request) {
    const results = await this.taxGuidesService.generate(dto);
    enrichEvent(req, {
      tax_guides: results.map(({ type, status, error }) => ({ type, status, error: error?.code })),
    });
    return {
      data: results,
      _links: { self: { href: `/${TAX_GUIDES_ROUTE}`, method: 'POST' } },
    };
  }
}
