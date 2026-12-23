import { NotFoundException } from '@nestjs/common';
import { DARF_MESSAGES } from '@modules/tax-guides/constants/tax-guides.constants';

export class DarfNotFoundException extends NotFoundException {
  constructor() {
    super(DARF_MESSAGES.NOT_FOUND);
  }
}
