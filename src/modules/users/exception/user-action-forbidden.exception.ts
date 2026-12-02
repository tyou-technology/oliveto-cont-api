import { ForbiddenException } from '@nestjs/common';

export class UserActionForbiddenException extends ForbiddenException {
  constructor(message: string) {
    super(message);
  }
}
