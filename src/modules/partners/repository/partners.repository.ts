import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PRISMA_ERROR_CODES } from '@common/constants/prisma-error-codes';
import { PrismaService } from '@modules/prisma/prisma.service';
import { PartnerEntity } from '@modules/partners/entity/partner.entity';
import { PartnerNotFoundException } from '@modules/partners/exception/partner-not-found.exception';
import {
  PartnerCreateData,
  PartnerWriteData,
} from '@modules/partners/types/partner-write-data.type';

const DISPLAY_ORDER: Prisma.PartnerOrderByWithRelationInput[] = [
  { displayOrder: 'asc' },
  { name: 'asc' },
];

@Injectable()
export class PartnersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: PartnerCreateData): Promise<PartnerEntity> {
    return this.prisma.partner.create({ data });
  }

  async findById(id: string): Promise<PartnerEntity> {
    const partner = await this.prisma.partner.findUnique({ where: { id } });
    if (!partner) throw new PartnerNotFoundException();
    return partner;
  }

  async findAll(): Promise<PartnerEntity[]> {
    return this.prisma.partner.findMany({ orderBy: DISPLAY_ORDER });
  }

  async findActive(): Promise<PartnerEntity[]> {
    return this.prisma.partner.findMany({ where: { isActive: true }, orderBy: DISPLAY_ORDER });
  }

  async update(id: string, data: PartnerWriteData): Promise<PartnerEntity> {
    try {
      return await this.prisma.partner.update({ where: { id }, data });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new PartnerNotFoundException();
      throw err;
    }
  }

  async delete(id: string): Promise<PartnerEntity> {
    try {
      return await this.prisma.partner.delete({ where: { id } });
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.RECORD_NOT_FOUND) throw new PartnerNotFoundException();
      throw err;
    }
  }
}
