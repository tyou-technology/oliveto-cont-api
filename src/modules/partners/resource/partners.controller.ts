import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '@common/decorators/public.decorator';
import { Roles } from '@common/decorators/roles.decorator';
import { Role } from '@common/types/enums';
import { enrichEvent } from '@common/utils/enrich-event.util';
import {
  BYTES_PER_MB,
  PARTNER_ACTIONS,
  PARTNER_LOGO,
  PARTNERS_ROUTES,
} from '@modules/partners/constants/partners.constants';
import { CreatePartnerRequest } from '@modules/partners/dto/create-partner.request';
import { UpdatePartnerRequest } from '@modules/partners/dto/update-partner.request';
import { PartnersService } from '@modules/partners/service/partners.service';

const COLLECTION_HREF = `/${PARTNERS_ROUTES.BASE}`;

const logoInterceptor = FileInterceptor(PARTNER_LOGO.field, {
  limits: { fileSize: PARTNER_LOGO.hardCeilingMb * BYTES_PER_MB, files: 1 },
});

const itemLinks = (id: string) => ({
  self: { href: `${COLLECTION_HREF}/${id}` },
  collection: { href: COLLECTION_HREF },
});

@ApiTags('partners')
@Controller(PARTNERS_ROUTES.BASE)
export class PartnersController {
  constructor(private readonly partnersService: PartnersService) {}

  @ApiOperation({ summary: 'List active partners for the public site' })
  @ApiOkResponse({ description: 'Active partners ordered by displayOrder, then name' })
  @Public()
  @Get(PARTNERS_ROUTES.ACTIVE)
  async listActive(@Req() req?: Request) {
    const partners = await this.partnersService.findActive();
    enrichEvent(req, { partner: { action: PARTNER_ACTIONS.LIST_ACTIVE, total: partners.length } });
    return {
      data: partners,
      _links: { self: { href: `${COLLECTION_HREF}/${PARTNERS_ROUTES.ACTIVE}` } },
    };
  }

  @ApiOperation({ summary: 'List all partners (Admin only)' })
  @ApiOkResponse({ description: 'All partners, active and inactive' })
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get()
  async listAll(@Req() req?: Request) {
    const partners = await this.partnersService.findAll();
    enrichEvent(req, { partner: { action: PARTNER_ACTIONS.LIST, total: partners.length } });
    return { data: partners, _links: { self: { href: COLLECTION_HREF } } };
  }

  @ApiOperation({ summary: 'Get partner by id (Admin only)' })
  @ApiOkResponse({ description: 'Partner detail' })
  @ApiNotFoundResponse({ description: 'Partner not found' })
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Get(PARTNERS_ROUTES.BY_ID)
  async findOne(@Param('id') id: string, @Req() req?: Request) {
    const partner = await this.partnersService.findById(id);
    enrichEvent(req, { partner: { action: PARTNER_ACTIONS.VIEW, partner_id: id } });
    return { data: partner, _links: itemLinks(id) };
  }

  @ApiOperation({ summary: 'Create a partner with its logo (Admin only)' })
  @ApiConsumes('multipart/form-data')
  @ApiCreatedResponse({ description: 'Partner created' })
  @ApiBadRequestResponse({ description: 'Invalid fields or logo' })
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Post()
  @UseInterceptors(logoInterceptor)
  async create(
    @Body() dto: CreatePartnerRequest,
    @UploadedFile() logo?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    const partner = await this.partnersService.create(dto, logo);
    enrichEvent(req, { partner: { action: PARTNER_ACTIONS.CREATE, partner_id: partner.id } });
    return { data: partner, _links: itemLinks(partner.id) };
  }

  @ApiOperation({ summary: 'Update a partner; a new logo replaces the old one (Admin only)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'Partner updated' })
  @ApiNotFoundResponse({ description: 'Partner not found' })
  @ApiBadRequestResponse({ description: 'Invalid fields or logo' })
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @Patch(PARTNERS_ROUTES.BY_ID)
  @UseInterceptors(logoInterceptor)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePartnerRequest,
    @UploadedFile() logo?: Express.Multer.File,
    @Req() req?: Request,
  ) {
    const partner = await this.partnersService.update(id, dto, logo);
    enrichEvent(req, {
      partner: { action: PARTNER_ACTIONS.UPDATE, partner_id: id, logo_replaced: Boolean(logo) },
    });
    return { data: partner, _links: itemLinks(id) };
  }

  @ApiOperation({ summary: 'Delete a partner and its logo (Admin only)' })
  @ApiNoContentResponse({ description: 'Partner deleted' })
  @ApiNotFoundResponse({ description: 'Partner not found' })
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(PARTNERS_ROUTES.BY_ID)
  async remove(@Param('id') id: string, @Req() req?: Request): Promise<void> {
    await this.partnersService.delete(id);
    enrichEvent(req, { partner: { action: PARTNER_ACTIONS.DELETE, partner_id: id } });
  }
}
