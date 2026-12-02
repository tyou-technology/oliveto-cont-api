import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PARTNER_FIELD_LIMITS,
  PARTNER_LINK_PROTOCOLS,
} from '@modules/partners/constants/partners.constants';
import { toBoolean } from '@modules/partners/validation/to-boolean.transform';

// Sent as multipart/form-data together with the `logo` file, so every field
// arrives as a string and is converted explicitly here.
export class CreatePartnerRequest {
  @ApiProperty({ minLength: PARTNER_FIELD_LIMITS.nameMin, maxLength: PARTNER_FIELD_LIMITS.nameMax })
  @IsString()
  @IsNotEmpty()
  @Length(PARTNER_FIELD_LIMITS.nameMin, PARTNER_FIELD_LIMITS.nameMax)
  name: string;

  @ApiProperty({ example: 'https://wa.me/5543999999999' })
  @IsUrl({ protocols: PARTNER_LINK_PROTOCOLS, require_protocol: true })
  @MaxLength(PARTNER_FIELD_LIMITS.linkUrlMax)
  linkUrl: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  displayOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isActive?: boolean;
}
