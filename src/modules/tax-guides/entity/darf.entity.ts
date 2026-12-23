import { DarfPeriodType, Prisma } from '@prisma/client';

export class DarfEntity {
  id: string;
  companyId: string;
  description: string;
  revenueCode: string;
  revenueExtension: string;
  periodType: DarfPeriodType;
  period: string;
  dueDate: Date | null;
  quota: number | null;
  principalAmount: Prisma.Decimal;
  referenceNumber: string | null;
  archivedAt: Date | null;
  createdAt: Date;
}
