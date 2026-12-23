import { ApiProperty } from '@nestjs/swagger';
import { GuideType } from '@prisma/client';

export class GuideAmountsResponse {
  @ApiProperty({ example: 80.9 })
  principal: number;

  @ApiProperty({ example: 10.68 })
  fine: number;

  @ApiProperty({ example: 1.62 })
  interest: number;

  @ApiProperty({ example: 93.2 })
  total: number;
}

export class TaxGuideResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  companyId: string;

  @ApiProperty({ enum: GuideType })
  type: GuideType;

  @ApiProperty({ type: String, nullable: true, example: '2026-10' })
  period: string | null;

  @ApiProperty({ type: String, nullable: true })
  darfId: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-30' })
  paymentDate: string | null;

  @ApiProperty({ type: String, nullable: true })
  documentNumber: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-11-20' })
  dueDate: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-30' })
  payableUntil: string | null;

  @ApiProperty({ type: GuideAmountsResponse, nullable: true, description: 'Null for DCTFWEB' })
  amounts: GuideAmountsResponse | null;

  @ApiProperty({ type: String, nullable: true })
  pixCode: string | null;

  @ApiProperty({
    isArray: true,
    enum: ['PARTIAL_ACTIVE_DEBT', 'AUTOMATIC_DEBIT', 'INSTALLMENT_PLAN', 'ACCUMULATED_AMOUNTS'],
  })
  notices: string[];

  @ApiProperty({ example: 'das-mei-2026-10.pdf' })
  fileName: string;

  @ApiProperty()
  issuedAt: Date;
}
