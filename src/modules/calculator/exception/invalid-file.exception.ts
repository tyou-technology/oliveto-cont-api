import { BadRequestException } from '@nestjs/common';
import { CALCULATOR_ERROR_MESSAGES } from '@modules/calculator/constants/calculator.constants';

export class InvalidFileException extends BadRequestException {
  constructor(message: string = CALCULATOR_ERROR_MESSAGES.INVALID_FILE) {
    super(message);
  }
}
