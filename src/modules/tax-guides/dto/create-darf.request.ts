import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DarfPeriodType } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DARF_LIMITS, DATE_PATTERN } from '@modules/tax-guides/constants/tax-guides.constants';
import {
  ExclusiveWithQuota,
  MatchesPeriodType,
} from '@modules/tax-guides/validation/darf.validator';

export class CreateDarfRequest {
  @ApiProperty({ example: 'IRPJ 3º trimestre', description: 'What the client sees' })
  @IsString()
  @Length(DARF_LIMITS.descriptionMin, DARF_LIMITS.descriptionMax)
  description: string;

  @ApiProperty({ example: '0220' })
  @Matches(/^\d{4}$/)
  revenueCode: string;

  @ApiProperty({ example: '01' })
  @Matches(/^\d{2}$/)
  revenueExtension: string;

  @ApiProperty({ enum: DarfPeriodType })
  @IsEnum(DarfPeriodType)
  periodType: DarfPeriodType;

  @ApiProperty({ example: '03/2026', description: 'Sicalc format for the periodType' })
  @MatchesPeriodType()
  period: string;

  @ApiPropertyOptional({ example: '2026-10-30', description: 'Exactly one of dueDate and quota' })
  @ValidateIf((dto: CreateDarfRequest) => (dto.quota ?? null) === null || Boolean(dto.dueDate))
  @ExclusiveWithQuota()
  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  dueDate?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(DARF_LIMITS.quotaMax)
  quota?: number;

  @ApiProperty({ example: 1000.5, description: 'In reais' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(DARF_LIMITS.amountMin)
  @Max(DARF_LIMITS.amountMax)
  principalAmount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(DARF_LIMITS.referenceMax)
  referenceNumber?: string;
}
