import { ApiProperty } from '@nestjs/swagger';
import { PublicPartnerResponse } from '@modules/partners/dto/public-partner.response';

export class PartnerResponse extends PublicPartnerResponse {
  @ApiProperty()
  displayOrder: number;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
