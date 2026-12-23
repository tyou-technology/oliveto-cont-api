import { GuideType, Prisma } from '@prisma/client';

/** Every column but the PDF, which is only loaded to be downloaded. */
export class TaxGuideEntity {
  id: string;
  companyId: string;
  type: GuideType;
  period: string | null;
  darfId: string | null;
  paymentDate: Date | null;
  documentNumber: string | null;
  dueDate: Date | null;
  payableUntil: Date | null;
  principal: Prisma.Decimal | null;
  fine: Prisma.Decimal | null;
  interest: Prisma.Decimal | null;
  total: Prisma.Decimal | null;
  pixCode: string | null;
  notices: string[];
  issuedAt: Date | null;
}
