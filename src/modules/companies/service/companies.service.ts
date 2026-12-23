import { Injectable } from '@nestjs/common';
import { PaginationMeta } from '@common/dto/api-response.dto';
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { Role } from '@common/types/enums';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { isRoleAtLeast } from '@common/utils/role-hierarchy.util';
import { stripHtml } from '@common/utils/sanitize.util';
import { CompanyDetailResponse, CompanyResponse } from '@modules/companies/dto/company.response';
import { CreateCompanyRequest } from '@modules/companies/dto/create-company.request';
import { UpdateCompanyRequest } from '@modules/companies/dto/update-company.request';
import { CompanyMapper } from '@modules/companies/mapper/company.mapper';
import { CompaniesRepository } from '@modules/companies/repository/companies.repository';

@Injectable()
export class CompaniesService {
  constructor(
    private readonly repository: CompaniesRepository,
    private readonly mapper: CompanyMapper,
  ) {}

  /** The access check of the client area: members reach their companies, admins reach all. */
  async findAccessible(actor: JwtPayload, companyId: string): Promise<CompanyResponse> {
    const company = isRoleAtLeast(actor.role, Role.ADMIN)
      ? await this.repository.findById(companyId)
      : await this.repository.findByIdForMember(companyId, actor.id);
    return this.mapper.toResponse(company);
  }

  async findMine(userId: string): Promise<CompanyResponse[]> {
    const companies = await this.repository.findByMember(userId);
    return companies.map((company) => this.mapper.toResponse(company));
  }

  async findById(id: string): Promise<CompanyDetailResponse> {
    return this.mapper.toDetailResponse(await this.repository.findById(id));
  }

  async list({
    page = 1,
    limit = 10,
  }: PaginationQueryRequest): Promise<{ data: CompanyDetailResponse[]; meta: PaginationMeta }> {
    const { companies, total } = await this.repository.findMany((page - 1) * limit, limit);
    return {
      data: companies.map((company) => this.mapper.toDetailResponse(company)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(dto: CreateCompanyRequest): Promise<CompanyDetailResponse> {
    const company = await this.repository.create({
      cnpj: dto.cnpj,
      name: stripHtml(dto.name).trim(),
      enabledGuides: dto.enabledGuides,
    });
    return this.mapper.toDetailResponse(company);
  }

  async update(id: string, dto: UpdateCompanyRequest): Promise<CompanyDetailResponse> {
    const company = await this.repository.update(id, {
      name: dto.name === undefined ? undefined : stripHtml(dto.name).trim(),
      enabledGuides: dto.enabledGuides,
    });
    return this.mapper.toDetailResponse(company);
  }

  async addMember(companyId: string, userId: string): Promise<void> {
    await this.repository.addMember(companyId, userId);
  }

  async removeMember(companyId: string, userId: string): Promise<void> {
    await this.repository.removeMember(companyId, userId);
  }
}
