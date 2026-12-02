import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '@common/types/enums';
import { stripHtml } from '@common/utils/sanitize.util';
import { USER_FIELD_LIMITS } from '@modules/users/constants/users.constants';

export const toPlainName = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? stripHtml(value).trim() : value;

export class CreateUserRequest {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: USER_FIELD_LIMITS.passwordMin })
  @IsString()
  @MinLength(USER_FIELD_LIMITS.passwordMin)
  password: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  avatarUrl?: string;
}

/**
 * Admin panel creation: initial role included, name sanitized. Sent as JSON or
 * multipart; the optional photo goes in the `avatar` file field.
 */
export class AdminCreateUserRequest {
  @ApiProperty({ maxLength: USER_FIELD_LIMITS.nameMax })
  @Transform(toPlainName)
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_FIELD_LIMITS.nameMax)
  name: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: USER_FIELD_LIMITS.passwordMin })
  @IsString()
  @MinLength(USER_FIELD_LIMITS.passwordMin)
  password: string;

  @ApiProperty({ enum: Role })
  @IsEnum(Role)
  role: Role;
}
