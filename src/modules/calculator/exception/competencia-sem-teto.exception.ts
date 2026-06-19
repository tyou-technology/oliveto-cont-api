import { UnprocessableEntityException } from '@nestjs/common';
import { CALCULATOR_ERROR_MESSAGES } from '@modules/calculator/constants/calculator.constants';

export class CompetenciaSemTetoException extends UnprocessableEntityException {
  constructor() {
    super(CALCULATOR_ERROR_MESSAGES.COMPETENCIA_SEM_TETO);
  }
}
