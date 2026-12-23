import { ApiProperty } from '@nestjs/swagger';
import { GuideType } from '@prisma/client';

export class CompanyResponse {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: '11222333000181' })
  cnpj: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: GuideType, isArray: true })
  enabledGuides: GuideType[];
}

export class CompanyMemberResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;
}

export class CompanyDetailResponse extends CompanyResponse {
  @ApiProperty({ type: [CompanyMemberResponse] })
  members: CompanyMemberResponse[];

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
