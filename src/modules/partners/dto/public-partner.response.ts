import { ApiProperty } from '@nestjs/swagger';

export class PublicPartnerResponse {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  logoUrl: string;

  @ApiProperty()
  linkUrl: string;
}
