import { NotFoundException } from '@nestjs/common';
import { TAX_GUIDE_NOT_FOUND } from '@modules/tax-guides/constants/tax-guides.constants';

export class TaxGuideNotFoundException extends NotFoundException {
  constructor() {
    super(TAX_GUIDE_NOT_FOUND);
  }
}
