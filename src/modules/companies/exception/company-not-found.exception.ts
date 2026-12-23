import { NotFoundException } from '@nestjs/common';
import { COMPANY_ERROR_MESSAGES } from '@modules/companies/constants/companies.constants';

export class CompanyNotFoundException extends NotFoundException {
  constructor(message: string = COMPANY_ERROR_MESSAGES.COMPANY_NOT_FOUND) {
    super(message);
  }
}
