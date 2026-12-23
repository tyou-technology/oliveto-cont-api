import { Injectable } from '@nestjs/common';
import { CompanyDetailResponse, CompanyResponse } from '@modules/companies/dto/company.response';
import { CompanyEntity, CompanyWithMembersEntity } from '@modules/companies/entity/company.entity';

@Injectable()
export class CompanyMapper {
  toResponse(company: CompanyEntity): CompanyResponse {
    return {
      id: company.id,
      cnpj: company.cnpj,
      name: company.name,
      enabledGuides: company.enabledGuides,
    };
  }

  toDetailResponse(company: CompanyWithMembersEntity): CompanyDetailResponse {
    return {
      ...this.toResponse(company),
      members: company.members.map(({ user }) => user),
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
    };
  }
}
