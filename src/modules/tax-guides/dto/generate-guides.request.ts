import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsISO8601,
  IsNumber,
  IsObject,
  IsOptional,
  Matches,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DATE_PATTERN,
  GUIDE_TYPES,
  PERIOD_PATTERN,
} from '@modules/tax-guides/constants/tax-guides.constants';
import { GuideType } from '@modules/tax-guides/types/guide-type.type';
import { IsCnpj, normalizeCnpj } from '@modules/tax-guides/validation/cnpj.validator';

export class DarfRequest {
  @ApiProperty({ example: '0561' })
  @Matches(/^\d{4}$/)
  revenueCode: string;

  @ApiProperty({ example: '07' })
  @Matches(/^\d{2}$/)
  revenueExtension: string;

  @ApiProperty({ example: '2026-11-19' })
  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  dueDate: string;

  @ApiProperty({ example: 1000.5, description: 'Original amount, in reais' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;
}

export class GenerateGuidesRequest {
  @ApiProperty({ example: '11.222.333/0001-81', description: 'With or without punctuation' })
  @Transform(({ value }) => (typeof value === 'string' ? normalizeCnpj(value) : value))
  @IsCnpj()
  cnpj: string;

  @ApiProperty({ example: '2026-10' })
  @Matches(PERIOD_PATTERN)
  period: string;

  @ApiPropertyOptional({
    enum: GUIDE_TYPES,
    isArray: true,
    description: 'Leave out for all documents; DARF is included when `darf` is sent',
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(GUIDE_TYPES, { each: true })
  types?: GuideType[];

  @ApiPropertyOptional({ example: '2026-12-30', description: 'Recalculates for this day' })
  @IsOptional()
  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  paymentDate?: string;

  @ApiPropertyOptional({ type: DarfRequest, description: 'Required for DARF' })
  @ValidateIf(
    ({ types, darf }: GenerateGuidesRequest) =>
      (darf ?? null) !== null || (Array.isArray(types) && types.includes('DARF')),
  )
  @IsObject()
  @ValidateNested()
  @Type(() => DarfRequest)
  darf?: DarfRequest;
}
