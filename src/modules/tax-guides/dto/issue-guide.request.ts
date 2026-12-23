import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GuideType } from '@prisma/client';
import { IsEnum, IsISO8601, IsOptional, IsString, Matches } from 'class-validator';
import { DATE_PATTERN, PERIOD_PATTERN } from '@modules/tax-guides/constants/tax-guides.constants';

export class IssueGuideRequest {
  @ApiProperty({ enum: GuideType })
  @IsEnum(GuideType)
  type: GuideType;

  @ApiPropertyOptional({
    example: '2026-10',
    description: 'YYYY-MM, or YYYY-13 for the 13th salary (DCTFWEB). Required unless DARF',
  })
  @IsOptional()
  @Matches(PERIOD_PATTERN)
  period?: string;

  @ApiPropertyOptional({ description: 'Required for DARF only' })
  @IsOptional()
  @IsString()
  darfId?: string;

  @ApiPropertyOptional({
    example: '2026-12-30',
    description: 'When the client will pay. Send it to recalculate. Required for DARF',
  })
  @IsOptional()
  @Matches(DATE_PATTERN)
  @IsISO8601({ strict: true })
  paymentDate?: string;
}
