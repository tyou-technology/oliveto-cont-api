import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GUIDE_TYPES } from '@modules/tax-guides/constants/tax-guides.constants';
import { GuideType } from '@modules/tax-guides/types/guide-type.type';

const GUIDE_ERROR_CODES = [
  'REFUSED',
  'AUTHORIZATION_MISSING',
  'PROVIDER_ERROR',
  'PROVIDER_TIMEOUT',
] as const;

export class GuideAmountsResponse {
  @ApiProperty()
  principal: number;

  @ApiProperty()
  fine: number;

  @ApiProperty()
  interest: number;

  @ApiProperty()
  total: number;
}

export class GuideDocumentResponse {
  @ApiProperty({ example: 'das-mei-11222333000181-2026-10.pdf' })
  fileName: string;

  @ApiProperty()
  pdfBase64: string;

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

  @ApiProperty({ type: [String], description: 'In Portuguese, to show next to the guide' })
  notices: string[];
}

export class GuideErrorResponse {
  @ApiProperty({ enum: GUIDE_ERROR_CODES })
  code: (typeof GUIDE_ERROR_CODES)[number];

  @ApiProperty({ description: 'In Portuguese, ready to show' })
  message: string;
}

export class GuideResultResponse {
  @ApiProperty({ enum: GUIDE_TYPES })
  type: GuideType;

  @ApiProperty({ enum: ['ISSUED', 'FAILED'] })
  status: 'ISSUED' | 'FAILED';

  @ApiPropertyOptional({ type: GuideDocumentResponse, description: 'When ISSUED' })
  document?: GuideDocumentResponse;

  @ApiPropertyOptional({ type: GuideErrorResponse, description: 'When FAILED' })
  error?: GuideErrorResponse;
}
