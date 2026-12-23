import { ApiProperty } from '@nestjs/swagger';
import { DarfPeriodType } from '@prisma/client';

export class DarfResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ example: '0220' })
  revenueCode: string;

  @ApiProperty({ example: '01' })
  revenueExtension: string;

  @ApiProperty({ enum: DarfPeriodType })
  periodType: DarfPeriodType;

  @ApiProperty({ example: '03/2026' })
  period: string;

  @ApiProperty({ type: String, nullable: true, example: '2026-10-30' })
  dueDate: string | null;

  @ApiProperty({ type: Number, nullable: true })
  quota: number | null;

  @ApiProperty({ example: 1000.5 })
  principalAmount: number;

  @ApiProperty({ type: String, nullable: true })
  referenceNumber: string | null;

  @ApiProperty()
  createdAt: Date;
}
