import { ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { GuideType } from '@prisma/client';
import { IsEnum, IsOptional, Matches } from 'class-validator';
import { PaginationQueryRequest } from '@common/dto/pagination.dto';
import { PERIOD_PATTERN } from '@modules/tax-guides/constants/tax-guides.constants';

export class GuideQueryRequest extends OmitType(PaginationQueryRequest, ['sort']) {
  @ApiPropertyOptional({ enum: GuideType })
  @IsOptional()
  @IsEnum(GuideType)
  type?: GuideType;

  @ApiPropertyOptional({ example: '2026-10' })
  @IsOptional()
  @Matches(PERIOD_PATTERN)
  period?: string;
}
