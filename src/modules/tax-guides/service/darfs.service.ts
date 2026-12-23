import { Injectable } from '@nestjs/common';
import { JwtPayload } from '@common/types/jwt-payload.type';
import { stripHtml } from '@common/utils/sanitize.util';
import { CompaniesService } from '@modules/companies/service/companies.service';
import { CreateDarfRequest } from '@modules/tax-guides/dto/create-darf.request';
import { DarfResponse } from '@modules/tax-guides/dto/darf.response';
import { TaxGuideMapper } from '@modules/tax-guides/mapper/tax-guide.mapper';
import { DarfsRepository } from '@modules/tax-guides/repository/darfs.repository';
import { toDbDate } from '@modules/tax-guides/utils/sao-paulo-date.util';

@Injectable()
export class DarfsService {
  constructor(
    private readonly companies: CompaniesService,
    private readonly repository: DarfsRepository,
    private readonly mapper: TaxGuideMapper,
  ) {}

  async list(actor: JwtPayload, companyId: string): Promise<DarfResponse[]> {
    await this.companies.findAccessible(actor, companyId);
    const darfs = await this.repository.findActive(companyId);
    return darfs.map((darf) => this.mapper.toDarfResponse(darf));
  }

  async create(
    actor: JwtPayload,
    companyId: string,
    dto: CreateDarfRequest,
  ): Promise<DarfResponse> {
    await this.companies.findAccessible(actor, companyId);
    const darf = await this.repository.create({
      companyId,
      description: stripHtml(dto.description).trim(),
      revenueCode: dto.revenueCode,
      revenueExtension: dto.revenueExtension,
      periodType: dto.periodType,
      period: dto.period,
      dueDate: toDbDate(dto.dueDate),
      quota: dto.quota,
      principalAmount: dto.principalAmount,
      referenceNumber: dto.referenceNumber,
    });
    return this.mapper.toDarfResponse(darf);
  }

  async archive(companyId: string, darfId: string): Promise<void> {
    await this.repository.archive(companyId, darfId);
  }

  /** The caller has already checked access to the company. */
  async findForIssue(companyId: string, darfId: string): Promise<DarfResponse> {
    return this.mapper.toDarfResponse(await this.repository.findActiveById(companyId, darfId));
  }
}
