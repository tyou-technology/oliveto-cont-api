import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '@common/types/enums';
import { toBoolean } from '@common/utils/to-boolean.transform';
import { USER_FIELD_LIMITS } from '@modules/users/constants/users.constants';
import { toPlainName } from '@modules/users/dto/create-user.request';

export class UpdateUserRequest {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ minLength: USER_FIELD_LIMITS.passwordMin })
  @IsOptional()
  @IsString()
  @MinLength(USER_FIELD_LIMITS.passwordMin)
  password?: string;

  @ApiPropertyOptional({ description: 'true removes the current photo' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  removeAvatar?: boolean;
}

/**
 * Admin panel edit of a user's profile. Sent as JSON or multipart; a new photo
 * goes in the `avatar` file field, `removeAvatar: true` deletes the current one.
 */
export class AdminUpdateUserRequest {
  @ApiPropertyOptional({ maxLength: USER_FIELD_LIMITS.nameMax })
  @IsOptional()
  @Transform(toPlainName)
  @IsString()
  @IsNotEmpty()
  @MaxLength(USER_FIELD_LIMITS.nameMax)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'true removes the current photo' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  removeAvatar?: boolean;
}

export class UpdateUserRoleRequest {
  @ApiProperty({ enum: Role })
  @IsEnum(Role)
  role: Role;
}

/** Same password rule as user creation. */
export class ChangeUserPasswordRequest {
  @ApiProperty({ minLength: USER_FIELD_LIMITS.passwordMin })
  @IsString()
  @MinLength(USER_FIELD_LIMITS.passwordMin)
  password: string;
}
