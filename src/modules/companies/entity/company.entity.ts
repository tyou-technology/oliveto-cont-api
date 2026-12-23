import { GuideType } from '@prisma/client';

export class CompanyEntity {
  id: string;
  cnpj: string;
  name: string;
  enabledGuides: GuideType[];
  createdAt: Date;
  updatedAt: Date;
}

export class CompanyWithMembersEntity extends CompanyEntity {
  members: { user: { id: string; name: string; email: string } }[];
}
