import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PRISMA_ERROR_CODES } from '@common/constants/prisma-error-codes';
import { PrismaService } from '@modules/prisma/prisma.service';
import { COMPANY_ERROR_MESSAGES } from '@modules/companies/constants/companies.constants';
import { CompanyEntity, CompanyWithMembersEntity } from '@modules/companies/entity/company.entity';
import { CnpjAlreadyRegisteredException } from '@modules/companies/exception/cnpj-already-registered.exception';
import { CompanyNotFoundException } from '@modules/companies/exception/company-not-found.exception';
import {
  CompanyCreateData,
  CompanyUpdateData,
} from '@modules/companies/types/company-write-data.type';

const WITH_MEMBERS = {
  members: {
    select: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.CompanyInclude;

@Injectable()
export class CompaniesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CompanyCreateData): Promise<CompanyWithMembersEntity> {
    try {
      return await this.prisma.company.create({ data, include: WITH_MEMBERS });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT)
        throw new CnpjAlreadyRegisteredException();
      throw err;
    }
  }

  async update(id: string, data: CompanyUpdateData): Promise<CompanyWithMembersEntity> {
    try {
      return await this.prisma.company.update({ where: { id }, data, include: WITH_MEMBERS });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new CompanyNotFoundException();
      throw err;
    }
  }

  async findById(id: string): Promise<CompanyWithMembersEntity> {
    const company = await this.prisma.company.findUnique({ where: { id }, include: WITH_MEMBERS });
    if (!company) throw new CompanyNotFoundException();
    return company;
  }

  /** Same error for "does not exist" and "not yours", so ids cannot be probed. */
  async findByIdForMember(id: string, userId: string): Promise<CompanyEntity> {
    const company = await this.prisma.company.findFirst({
      where: { id, members: { some: { userId } } },
    });
    if (!company) throw new CompanyNotFoundException();
    return company;
  }

  async findByMember(userId: string): Promise<CompanyEntity[]> {
    return this.prisma.company.findMany({
      where: { members: { some: { userId } } },
      orderBy: { name: 'asc' },
    });
  }

  async findMany(
    skip: number,
    take: number,
  ): Promise<{ companies: CompanyWithMembersEntity[]; total: number }> {
    const [companies, total] = await Promise.all([
      this.prisma.company.findMany({
        skip,
        take,
        include: WITH_MEMBERS,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.company.count(),
    ]);
    return { companies, total };
  }

  async addMember(companyId: string, userId: string): Promise<void> {
    const member = { companyId, userId };
    try {
      await this.prisma.companyMember.upsert({
        where: { companyId_userId: member },
        create: member,
        update: {},
      });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.FOREIGN_KEY_CONSTRAINT)
        throw new CompanyNotFoundException(COMPANY_ERROR_MESSAGES.COMPANY_OR_USER_NOT_FOUND);
      throw err;
    }
  }

  async removeMember(companyId: string, userId: string): Promise<void> {
    await this.prisma.companyMember.deleteMany({ where: { companyId, userId } });
  }
}
