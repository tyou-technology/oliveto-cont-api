import { NotFoundException } from '@nestjs/common';
import { CALCULATOR_ERROR_MESSAGES } from '@modules/calculator/constants/calculator.constants';

export class JobNotFoundException extends NotFoundException {
  constructor() {
    super(CALCULATOR_ERROR_MESSAGES.JOB_NOT_FOUND);
  }
}
