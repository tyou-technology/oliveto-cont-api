import { BadRequestException } from '@nestjs/common';
import { PARTNER_ERROR_MESSAGES } from '@modules/partners/constants/partners.constants';

export class InvalidPartnerLogoException extends BadRequestException {
  constructor(message: string = PARTNER_ERROR_MESSAGES.INVALID_LOGO) {
    super(message);
  }
}
