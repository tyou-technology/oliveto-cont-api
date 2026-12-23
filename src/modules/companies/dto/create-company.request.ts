import { ApiProperty } from '@nestjs/swagger';
import { GuideType } from '@prisma/client';
import { Transform } from 'class-transformer';
import { ArrayUnique, IsArray, IsEnum, IsString, Length } from 'class-validator';
import { COMPANY_FIELD_LIMITS } from '@modules/companies/constants/companies.constants';
import { IsCnpj, normalizeCnpj } from '@modules/companies/validation/cnpj.validator';

export class CreateCompanyRequest {
  @ApiProperty({ example: '11.222.333/0001-81', description: 'With or without punctuation' })
  @Transform(({ value }) => (typeof value === 'string' ? normalizeCnpj(value) : value))
  @IsCnpj()
  cnpj: string;

  @ApiProperty({ minLength: COMPANY_FIELD_LIMITS.nameMin, maxLength: COMPANY_FIELD_LIMITS.nameMax })
  @IsString()
  @Length(COMPANY_FIELD_LIMITS.nameMin, COMPANY_FIELD_LIMITS.nameMax)
  name: string;

  @ApiProperty({ enum: GuideType, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsEnum(GuideType, { each: true })
  enabledGuides: GuideType[];
}
