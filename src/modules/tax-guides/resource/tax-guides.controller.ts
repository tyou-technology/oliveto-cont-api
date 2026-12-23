import { Body, Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { enrichEvent } from '@common/utils/enrich-event.util';
import {
  PDF_RESPONSE,
  TAX_GUIDE_ACTIONS,
  TAX_GUIDES_ROUTES,
} from '@modules/tax-guides/constants/tax-guides.constants';
import { GuideQueryRequest } from '@modules/tax-guides/dto/guide-query.request';
import { IssueGuideRequest } from '@modules/tax-guides/dto/issue-guide.request';
import { TaxGuideResponse } from '@modules/tax-guides/dto/tax-guide.response';
import { TaxGuidesService } from '@modules/tax-guides/service/tax-guides.service';

const collectionHref = (companyId: string) => `/companies/${companyId}/tax-guides`;

const itemLinks = (companyId: string, guideId: string) => ({
  self: { href: `${collectionHref(companyId)}/${guideId}`, method: 'GET' },
  pdf: { href: `${collectionHref(companyId)}/${guideId}/pdf`, method: 'GET' },
  collection: { href: collectionHref(companyId), method: 'GET' },
});

@ApiTags('tax-guides')
@ApiBearerAuth()
@ApiNotFoundResponse({ description: 'Company or guide not found, or not linked to the user' })
@Controller(TAX_GUIDES_ROUTES.BASE)
export class TaxGuidesController {
  constructor(private readonly taxGuidesService: TaxGuidesService) {}

  @ApiOperation({
    summary: 'Generate a guide, or recalculate it with a new paymentDate',
    description: 'Synchronous; may take over 30 seconds. Error codes: docs/specs/tax-guides.md',
  })
  @ApiCreatedResponse({ type: TaxGuideResponse })
  @ApiBadRequestResponse({ description: 'Invalid field, period or payment date' })
  @ApiConflictResponse({ description: 'GUIDE_IN_PROGRESS' })
  @ApiUnprocessableEntityResponse({ description: 'Refused, e.g. DECLARATION_NOT_FOUND' })
  @ApiTooManyRequestsResponse({ description: 'DAILY_LIMIT_REACHED' })
  @ApiBadGatewayResponse({ description: 'GUIDE_PROVIDER_ERROR' })
  @ApiServiceUnavailableResponse({ description: 'GUIDE_PROVIDER_UNAVAILABLE' })
  @ApiGatewayTimeoutResponse({ description: 'GUIDE_PROVIDER_TIMEOUT' })
  @Post()
  async issue(
    @Param('companyId') companyId: string,
    @Body() dto: IssueGuideRequest,
    @CurrentUser() user: JwtPayload,
    @Req() req?: Request,
  ) {
    const event = { action: TAX_GUIDE_ACTIONS.ISSUE, company_id: companyId, type: dto.type };
    // Before the call, so a failure is logged with its context too.
    enrichEvent(req, { tax_guide: event });
    const guide = await this.taxGuidesService.issue(user, companyId, dto);
    enrichEvent(req, { tax_guide: { ...event, guide_id: guide.id } });
    return { data: guide, _links: itemLinks(companyId, guide.id) };
  }

  @ApiOperation({ summary: 'List the guides issued for a company, newest first' })
  @ApiOkResponse({ type: [TaxGuideResponse] })
  @Get()
  async list(
    @Param('companyId') companyId: string,
    @Query() query: GuideQueryRequest,
    @CurrentUser() user: JwtPayload,
    @Req() req?: Request,
  ) {
    const result = await this.taxGuidesService.list(user, companyId, query);
    enrichEvent(req, { tax_guide: { action: TAX_GUIDE_ACTIONS.LIST, company_id: companyId } });
    return { ...result, _links: { self: { href: collectionHref(companyId), method: 'GET' } } };
  }

  @ApiOperation({ summary: 'Get an issued guide' })
  @ApiOkResponse({ type: TaxGuideResponse })
  @Get(TAX_GUIDES_ROUTES.BY_ID)
  async findOne(
    @Param('companyId') companyId: string,
    @Param('guideId') guideId: string,
    @CurrentUser() user: JwtPayload,
    @Req() req?: Request,
  ) {
    const guide = await this.taxGuidesService.findOne(user, companyId, guideId);
    enrichEvent(req, { tax_guide: { action: TAX_GUIDE_ACTIONS.VIEW, guide_id: guideId } });
    return { data: guide, _links: itemLinks(companyId, guideId) };
  }

  // Writes the response itself: TransformInterceptor would wrap the file in { data }.
  @ApiOperation({ summary: 'Download the PDF of a guide' })
  @ApiProduces(PDF_RESPONSE.CONTENT_TYPE)
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @Get(TAX_GUIDES_ROUTES.PDF)
  async download(
    @Param('companyId') companyId: string,
    @Param('guideId') guideId: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { fileName, pdf } = await this.taxGuidesService.findPdf(user, companyId, guideId);
    enrichEvent(req, { tax_guide: { action: TAX_GUIDE_ACTIONS.DOWNLOAD, guide_id: guideId } });
    res
      .set({
        'Content-Type': PDF_RESPONSE.CONTENT_TYPE,
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': PDF_RESPONSE.CACHE_CONTROL,
      })
      .end(pdf);
  }
}
