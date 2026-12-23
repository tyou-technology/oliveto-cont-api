import { GuideType } from '@prisma/client';
import { DarfResponse } from '@modules/tax-guides/dto/darf.response';

export type DarfTerms = Omit<DarfResponse, 'id' | 'createdAt'>;

export interface GuideOrder {
  type: GuideType;
  cnpj: string;
  period: string | null;
  paymentDate: string | null;
  darf: DarfTerms | null;
}
