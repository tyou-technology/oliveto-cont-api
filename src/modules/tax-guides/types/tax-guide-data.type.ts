import { GuideType } from '@prisma/client';

/** The fields that make two issue requests identical. */
export interface GuideKey {
  companyId: string;
  type: GuideType;
  period: string | null;
  darfId: string | null;
  paymentDate: Date | null;
}

export interface GuideFilter {
  companyId: string;
  type?: GuideType;
  period?: string;
}
