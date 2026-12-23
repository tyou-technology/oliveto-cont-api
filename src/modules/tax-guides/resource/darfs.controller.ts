import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { Roles } from '@common/decorators/roles.decorator';
import { Role } from '@common/types/enums';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { enrichEvent } from '@common/utils/enrich-event.util';
import {
  DARFS_ROUTES,
  TAX_GUIDE_ACTIONS,
} from '@modules/tax-guides/constants/tax-guides.constants';
import { CreateDarfRequest } from '@modules/tax-guides/dto/create-darf.request';
import { DarfResponse } from '@modules/tax-guides/dto/darf.response';
import { DarfsService } from '@modules/tax-guides/service/darfs.service';

const collectionLinks = (companyId: string) => ({
  self: { href: `/companies/${companyId}/darfs`, method: 'GET' },
});

@ApiTags('tax-guides')
@ApiBearerAuth()
@ApiNotFoundResponse({ description: 'Company or DARF not found, or not linked to the user' })
@Controller(DARFS_ROUTES.BASE)
export class DarfsController {
  constructor(private readonly darfsService: DarfsService) {}

  @ApiOperation({ summary: 'List the DARFs a client can issue' })
  @ApiOkResponse({ type: [DarfResponse] })
  @Get()
  async list(
    @Param('companyId') companyId: string,
    @CurrentUser() user: JwtPayload,
    @Req() req?: Request,
  ) {
    const darfs = await this.darfsService.list(user, companyId);
    enrichEvent(req, {
      tax_guide: { action: TAX_GUIDE_ACTIONS.LIST_DARFS, company_id: companyId },
    });
    return { data: darfs, _links: collectionLinks(companyId) };
  }

  @ApiOperation({ summary: 'Register a DARF for a company (admin only)' })
  @ApiCreatedResponse({ type: DarfResponse })
  @Roles(Role.ADMIN)
  @Post()
  async create(
    @Param('companyId') companyId: string,
    @Body() dto: CreateDarfRequest,
    @CurrentUser() user: JwtPayload,
    @Req() req?: Request,
  ) {
    const darf = await this.darfsService.create(user, companyId, dto);
    enrichEvent(req, {
      tax_guide: { action: TAX_GUIDE_ACTIONS.CREATE_DARF, company_id: companyId, darf_id: darf.id },
    });
    return { data: darf, _links: collectionLinks(companyId) };
  }

  @ApiOperation({ summary: 'Remove a DARF; guides already issued are kept (admin only)' })
  @ApiNoContentResponse({ description: 'DARF removed' })
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(DARFS_ROUTES.BY_ID)
  async remove(
    @Param('companyId') companyId: string,
    @Param('darfId') darfId: string,
    @Req() req?: Request,
  ): Promise<void> {
    await this.darfsService.archive(companyId, darfId);
    enrichEvent(req, { tax_guide: { action: TAX_GUIDE_ACTIONS.ARCHIVE_DARF, darf_id: darfId } });
  }
}
