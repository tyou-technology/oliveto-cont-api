import { GuideType } from '@prisma/client';

export interface CompanyUpdateData {
  name?: string;
  enabledGuides?: GuideType[];
}

export interface CompanyCreateData {
  cnpj: string;
  name: string;
  enabledGuides: GuideType[];
}
