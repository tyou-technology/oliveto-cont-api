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
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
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
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { Role } from '@common/types/enums';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { enrichEvent } from '@common/utils/enrich-event.util';
import {
  COMPANIES_ROUTES,
  COMPANY_ACTIONS,
} from '@modules/companies/constants/companies.constants';
import { CompanyDetailResponse, CompanyResponse } from '@modules/companies/dto/company.response';
import { CreateCompanyRequest } from '@modules/companies/dto/create-company.request';
import { UpdateCompanyRequest } from '@modules/companies/dto/update-company.request';
import { CompaniesService } from '@modules/companies/service/companies.service';

const COLLECTION_HREF = `/${COMPANIES_ROUTES.BASE}`;

const itemLinks = (id: string) => ({
  self: { href: `${COLLECTION_HREF}/${id}`, method: 'GET' },
  collection: { href: COLLECTION_HREF, method: 'GET' },
});

@ApiTags('companies')
@ApiBearerAuth()
@Controller(COMPANIES_ROUTES.BASE)
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @ApiOperation({ summary: 'List the companies linked to the current user' })
  @ApiOkResponse({ type: [CompanyResponse] })
  @Get(COMPANIES_ROUTES.MINE)
  async listMine(@CurrentUser() user: JwtPayload, @Req() req?: Request) {
    const companies = await this.companiesService.findMine(user.id);
    enrichEvent(req, { company: { action: COMPANY_ACTIONS.LIST_MINE, total: companies.length } });
    return {
      data: companies,
      _links: { self: { href: `${COLLECTION_HREF}/${COMPANIES_ROUTES.MINE}`, method: 'GET' } },
    };
  }

  @ApiOperation({ summary: 'List all companies (admin only)' })
  @ApiOkResponse({ type: [CompanyDetailResponse] })
  @Roles(Role.ADMIN)
  @Get()
  async list(@Query() query: PaginationQueryRequest, @Req() req?: Request) {
    const result = await this.companiesService.list(query);
    enrichEvent(req, { company: { action: COMPANY_ACTIONS.LIST, total: result.meta.total } });
    return { ...result, _links: { self: { href: COLLECTION_HREF, method: 'GET' } } };
  }

  @ApiOperation({ summary: 'Get a company and its members (admin only)' })
  @ApiOkResponse({ type: CompanyDetailResponse })
  @ApiNotFoundResponse({ description: 'Company not found' })
  @Roles(Role.ADMIN)
  @Get(COMPANIES_ROUTES.BY_ID)
  async findOne(@Param('companyId') companyId: string, @Req() req?: Request) {
    const company = await this.companiesService.findById(companyId);
    enrichEvent(req, { company: { action: COMPANY_ACTIONS.VIEW, company_id: companyId } });
    return { data: company, _links: itemLinks(companyId) };
  }

  @ApiOperation({ summary: 'Register a company (admin only)' })
  @ApiCreatedResponse({ type: CompanyDetailResponse })
  @ApiConflictResponse({ description: 'CNPJ_ALREADY_REGISTERED' })
  @Roles(Role.ADMIN)
  @Post()
  async create(@Body() dto: CreateCompanyRequest, @Req() req?: Request) {
    const company = await this.companiesService.create(dto);
    enrichEvent(req, { company: { action: COMPANY_ACTIONS.CREATE, company_id: company.id } });
    return { data: company, _links: itemLinks(company.id) };
  }

  @ApiOperation({ summary: 'Update the name or the enabled guides (admin only)' })
  @ApiOkResponse({ type: CompanyDetailResponse })
  @ApiNotFoundResponse({ description: 'Company not found' })
  @Roles(Role.ADMIN)
  @Patch(COMPANIES_ROUTES.BY_ID)
  async update(
    @Param('companyId') companyId: string,
    @Body() dto: UpdateCompanyRequest,
    @Req() req?: Request,
  ) {
    const company = await this.companiesService.update(companyId, dto);
    enrichEvent(req, { company: { action: COMPANY_ACTIONS.UPDATE, company_id: companyId } });
    return { data: company, _links: itemLinks(companyId) };
  }

  @ApiOperation({ summary: 'Give a user access to a company (admin only)' })
  @ApiNoContentResponse({ description: 'Linked, or already was' })
  @ApiNotFoundResponse({ description: 'Company or user not found' })
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put(COMPANIES_ROUTES.MEMBER)
  async addMember(
    @Param('companyId') companyId: string,
    @Param('userId') userId: string,
    @Req() req?: Request,
  ): Promise<void> {
    await this.companiesService.addMember(companyId, userId);
    enrichEvent(req, {
      company: { action: COMPANY_ACTIONS.LINK_MEMBER, company_id: companyId, member_id: userId },
    });
  }

  @ApiOperation({ summary: 'Remove the access of a user to a company (admin only)' })
  @ApiNoContentResponse({ description: 'Unlinked, or was not linked' })
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(COMPANIES_ROUTES.MEMBER)
  async removeMember(
    @Param('companyId') companyId: string,
    @Param('userId') userId: string,
    @Req() req?: Request,
  ): Promise<void> {
    await this.companiesService.removeMember(companyId, userId);
    enrichEvent(req, {
      company: { action: COMPANY_ACTIONS.UNLINK_MEMBER, company_id: companyId, member_id: userId },
    });
  }
}
