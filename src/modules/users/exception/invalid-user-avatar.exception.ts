import { BadRequestException } from '@nestjs/common';
import { USER_ERROR_MESSAGES } from '@modules/users/constants/users.constants';

export class InvalidUserAvatarException extends BadRequestException {
  constructor(message: string = USER_ERROR_MESSAGES.INVALID_AVATAR) {
    super(message);
  }
}
