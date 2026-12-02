import { NotFoundException } from '@nestjs/common';
import { PARTNER_ERROR_MESSAGES } from '@modules/partners/constants/partners.constants';

export class PartnerNotFoundException extends NotFoundException {
  constructor() {
    super(PARTNER_ERROR_MESSAGES.PARTNER_NOT_FOUND);
  }
}
