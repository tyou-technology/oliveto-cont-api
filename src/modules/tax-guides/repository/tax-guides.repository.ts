import { Injectable } from '@nestjs/common';
import { GuideStatus, Prisma } from '@prisma/client';
import { PRISMA_ERROR_CODES } from '@common/constants/prisma-error-codes';
import { PrismaService } from '@modules/prisma/prisma.service';
import { FAILURE_INTERRUPTED } from '@modules/tax-guides/constants/tax-guide-errors.constants';
import { TaxGuideEntity } from '@modules/tax-guides/entity/tax-guide.entity';
import { TaxGuideException } from '@modules/tax-guides/exception/tax-guide.exception';
import { TaxGuideNotFoundException } from '@modules/tax-guides/exception/tax-guide-not-found.exception';
import { GuideFilter, GuideKey } from '@modules/tax-guides/types/tax-guide-data.type';

const GUIDE_SELECT = {
  id: true,
  companyId: true,
  type: true,
  period: true,
  darfId: true,
  paymentDate: true,
  documentNumber: true,
  dueDate: true,
  payableUntil: true,
  principal: true,
  fine: true,
  interest: true,
  total: true,
  pixCode: true,
  notices: true,
  issuedAt: true,
} satisfies Prisma.TaxGuideSelect;

@Injectable()
export class TaxGuidesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Opens the only PENDING guide a company may have; the unique `pendingLock` decides races. */
  async openPending(key: GuideKey, requestedById: string): Promise<string> {
    try {
      const { id } = await this.prisma.taxGuide.create({
        data: { ...key, requestedById, pendingLock: key.companyId },
        select: { id: true },
      });
      return id;
    } catch (err) {
      if (err?.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT)
        throw new TaxGuideException('GUIDE_IN_PROGRESS');
      throw err;
    }
  }

  async releaseInterrupted(companyId: string, createdBefore: Date): Promise<void> {
    await this.prisma.taxGuide.updateMany({
      where: { pendingLock: companyId, createdAt: { lt: createdBefore } },
      data: { status: GuideStatus.FAILED, pendingLock: null, failureCode: FAILURE_INTERRUPTED },
    });
  }

  async discard(id: string): Promise<void> {
    await this.prisma.taxGuide.delete({ where: { id }, select: { id: true } });
  }

  async markIssued(id: string, data: Prisma.TaxGuideUpdateInput): Promise<TaxGuideEntity> {
    return this.prisma.taxGuide.update({
      where: { id },
      data: { ...data, status: GuideStatus.ISSUED, pendingLock: null, issuedAt: new Date() },
      select: GUIDE_SELECT,
    });
  }

  async markFailed(id: string, failureCode: string, providerCodes: string[]): Promise<void> {
    await this.prisma.taxGuide.update({
      where: { id },
      data: { status: GuideStatus.FAILED, pendingLock: null, failureCode, providerCodes },
      select: { id: true },
    });
  }

  async findIssuedSince(key: GuideKey, since: Date): Promise<TaxGuideEntity | null> {
    return this.prisma.taxGuide.findFirst({
      where: { ...key, status: GuideStatus.ISSUED, issuedAt: { gte: since } },
      orderBy: { issuedAt: 'desc' },
      select: GUIDE_SELECT,
    });
  }

  async countSince(companyId: string, since: Date): Promise<number> {
    return this.prisma.taxGuide.count({ where: { companyId, createdAt: { gte: since } } });
  }

  async findIssued(companyId: string, id: string): Promise<TaxGuideEntity> {
    const guide = await this.prisma.taxGuide.findFirst({
      where: { id, companyId, status: GuideStatus.ISSUED },
      select: GUIDE_SELECT,
    });
    if (!guide) throw new TaxGuideNotFoundException();
    return guide;
  }

  async findPdf(companyId: string, id: string): Promise<{ guide: TaxGuideEntity; pdf: Buffer }> {
    const row = await this.prisma.taxGuide.findFirst({
      where: { id, companyId, status: GuideStatus.ISSUED },
      select: { ...GUIDE_SELECT, pdf: true },
    });
    if (!row) throw new TaxGuideNotFoundException();
    const { pdf, ...guide } = row;
    return { guide, pdf };
  }

  async findIssuedPage(
    filter: GuideFilter,
    skip: number,
    take: number,
  ): Promise<{ guides: TaxGuideEntity[]; total: number }> {
    const where = { ...filter, status: GuideStatus.ISSUED };
    const [guides, total] = await Promise.all([
      this.prisma.taxGuide.findMany({
        where,
        skip,
        take,
        orderBy: [{ issuedAt: 'desc' }, { id: 'asc' }],
        select: GUIDE_SELECT,
      }),
      this.prisma.taxGuide.count({ where }),
    ]);
    return { guides, total };
  }
}
