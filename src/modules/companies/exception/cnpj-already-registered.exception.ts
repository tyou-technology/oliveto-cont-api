import { ConflictException } from '@nestjs/common';
import {
  COMPANY_ERROR_CODES,
  COMPANY_ERROR_MESSAGES,
} from '@modules/companies/constants/companies.constants';

export class CnpjAlreadyRegisteredException extends ConflictException {
  constructor() {
    super({
      code: COMPANY_ERROR_CODES.CNPJ_ALREADY_REGISTERED,
      message: COMPANY_ERROR_MESSAGES.CNPJ_ALREADY_REGISTERED,
    });
  }
}
